import { ensureSeeded, getDb, type Product, type SyncQueueRow } from "./db";
import { supabase } from "@/integrations/supabase/client";
import { summarizeQueue, type QueueHealth } from "./sync-queue-health";
import { backoffFor, STUCK_AFTER_ATTEMPTS } from "./sync-retry-policy";

export { STUCK_AFTER_ATTEMPTS };

/**
 * ShelfOS sync engine — durable, offline-first.
 *
 * Every sale, shift close and stock adjustment is written to IndexedDB first
 * and mirrored into `sync_queue`. Nothing is ever dropped: the queue survives
 * reloads, browser restarts and days without a network. When connectivity
 * returns the queue is drained oldest-first and uploaded to the cloud with
 * idempotent upserts keyed on the device-generated local id, so a retry can
 * never create a duplicate sale.
 *
 * Failures use exponential backoff (30s -> 30min cap) and NEVER become
 * permanent: a row keeps its "pending" status forever until it is accepted by
 * the server. Rows that keep failing are simply retried less often.
 */

/**
 * Ask the browser to keep IndexedDB out of its eviction pool. Without this a
 * till holding days of offline sales could have its storage cleared under
 * pressure. Safe to call repeatedly.
 */
export async function requestDurableStorage(): Promise<boolean> {
  try {
    if (typeof navigator === "undefined" || !navigator.storage) return false;
    if (await navigator.storage.persisted?.()) return true;
    return (await navigator.storage.persist?.()) ?? false;
  } catch {
    return false;
  }
}

export interface StorageHealth {
  persisted: boolean;
  usageBytes: number;
  quotaBytes: number;
}

export async function storageHealth(): Promise<StorageHealth> {
  const empty = { persisted: false, usageBytes: 0, quotaBytes: 0 };
  try {
    if (typeof navigator === "undefined" || !navigator.storage) return empty;
    const persisted = (await navigator.storage.persisted?.()) ?? false;
    const est = (await navigator.storage.estimate?.()) ?? {};
    return { persisted, usageBytes: est.usage ?? 0, quotaBytes: est.quota ?? 0 };
  } catch {
    return empty;
  }
}

async function currentUserId(): Promise<string | null> {
  try {
    const { data } = await supabase.auth.getSession();
    return data.session?.user?.id ?? null;
  } catch {
    return null;
  }
}

async function isManager(userId: string): Promise<boolean> {
  const { data, error } = await supabase.from("profiles").select("role").eq("id", userId).maybeSingle();
  if (error) throw new Error(error.message);
  return data?.role === "manager";
}

function productData(product: Product, updatedAt: string) {
  return {
    sku: product.sku,
    name: product.name,
    category: product.category,
    subcategory: product.subcategory ?? null,
    selling_price: product.selling_price,
    stock_quantity: product.stock_quantity,
    min_stock_alert: product.min_stock_alert,
    is_archived: product.is_archived,
    updated_at: updatedAt,
  };
}

/** Upload one queued change. Throws to schedule a retry; returns only when accepted. */
async function pushEntity(
  row: SyncQueueRow,
  userId: string,
  manager: boolean,
): Promise<void> {
  const db = getDb();

  if (row.entity_type === "order") {
    const localId = row.entity_id;
    if (!localId) throw new Error("Queued sale is missing its local reference");
    const order = await db.orders.where("local_id").equals(localId).first();
    if (!order) throw new Error(`Queued sale ${localId} is not available on this till`);
    const items = await db.order_items.where("order_id").equals(localId).toArray();
    const lines: Array<{ item: (typeof items)[number]; product: Product }> = [];
    for (const item of items) {
      const product = await db.products.get(item.product_id);
      if (!product?.sku) throw new Error(`Product for sale ${localId} is missing from this till`);
      lines.push({ item, product });
    }

    const { error } = await supabase.from("orders").upsert(
      {
        user_id: userId,
        local_id: localId,
        cashier_id: order.cashier_id,
        total_amount: order.total_amount,
        payment_method: order.payment_method,
        split_details: order.split_details ?? {},
        status: order.status,
        sold_at: new Date(order.created_at).toISOString(),
      },
      { onConflict: "user_id,local_id" },
    );
    if (error) throw new Error(error.message);

    if (lines.length > 0) {
      const { error: itemErr } = await supabase.from("order_items").upsert(
        lines.map(({ item, product }, i) => ({
          user_id: userId,
          order_local_id: localId,
          line_no: i,
          product_name: item.product_name,
          sku: product.sku,
          quantity: item.quantity,
          unit_price: item.unit_price,
          unit_cost: item.unit_cost,
        })),
        { onConflict: "user_id,order_local_id,line_no" },
      );
      if (itemErr) throw new Error(itemErr.message);
    }

    for (let lineNo = 0; lineNo < lines.length; lineNo += 1) {
      const line = lines[lineNo];
      if (!line) continue;
      const { error: stockError } = await supabase.rpc("apply_store_stock_event", {
        _local_id: `SALE-${localId}-${lineNo}`,
        _sku: line.product.sku,
        _delta: -line.item.quantity,
        _reason: `Sale ${localId}`,
        _changed_at: new Date(order.created_at).toISOString(),
      });
      if (stockError) throw new Error(stockError.message);
    }
    return;
  }

  if (row.entity_type === "shift_close") {
    const p = (row.payload ?? {}) as { shift_id?: number };
    if (!p.shift_id) throw new Error("Queued shift close is missing its shift reference");
    const shift = await db.shifts.get(p.shift_id);
    if (!shift) throw new Error(`Shift ${p.shift_id} is not available on this till`);
    const localId = `SH-${p.shift_id}`;
    const { error } = await supabase.from("shifts").upsert(
      {
        user_id: userId,
        local_id: localId,
        cashier_id: shift.cashier_id,
        opening_float: shift.opening_float,
        closing_cash_counted: shift.closing_cash_counted,
        expected_cash: shift.expected_cash,
        difference: shift.difference,
        status: shift.status,
        opened_at: new Date(shift.opened_at).toISOString(),
        closed_at: shift.closed_at ? new Date(shift.closed_at).toISOString() : null,
      },
      { onConflict: "user_id,local_id" },
    );
    if (error) throw new Error(error.message);
    return;
  }

  if (row.entity_type === "stock_adjustment") {
    const p = (row.payload ?? {}) as { product_id?: number; delta?: number; reason?: string };
    const product = p.product_id ? await db.products.get(p.product_id) : undefined;
    if (!product?.sku || !row.id) throw new Error("Stock adjustment is missing its product or queue reference");
    const localId = `ADJ-${row.id}-${row.timestamp}`;
    const { error } = await supabase.from("stock_adjustments").upsert(
      {
        user_id: userId,
        local_id: localId,
        product_name: product.name,
        sku: product.sku,
        delta: p.delta ?? 0,
        reason: p.reason ?? null,
        adjusted_at: new Date(row.timestamp).toISOString(),
      },
      { onConflict: "user_id,local_id" },
    );
    if (error) throw new Error(error.message);
    const { error: stockError } = await supabase.rpc("apply_store_stock_event", {
      _local_id: localId,
      _sku: product.sku,
      _delta: p.delta ?? 0,
      _reason: p.reason ?? "Manual adjustment",
      _changed_at: new Date(row.timestamp).toISOString(),
    });
    if (stockError) throw new Error(stockError.message);
    return;
  }

  if (row.entity_type === "product_create" || row.entity_type === "product_update") {
    const product = row.payload as Partial<Product> | null;
    if (!product || !product.sku || !product.name || !product.category) {
      throw new Error("Queued item is missing its name, SKU, or category");
    }
    const updatedAt = new Date(row.timestamp).toISOString();
    const { error } = await supabase.from("store_products").upsert(
      {
        sku: product.sku,
        name: product.name,
        category: product.category,
        subcategory: product.subcategory ?? null,
        selling_price: Number(product.selling_price) || 0,
        stock_quantity: Number(product.stock_quantity) || 0,
        min_stock_alert: Number(product.min_stock_alert) || 0,
        is_archived: product.is_archived === 1 ? 1 : 0,
        updated_at: updatedAt,
      },
      { onConflict: "sku" },
    );
    if (error) throw new Error(error.message);

    if (manager) {
      const costPrice = Number(product.cost_price);
      if (!Number.isFinite(costPrice) || costPrice < 0) {
        throw new Error("Buying cost is invalid and needs manager review");
      }
      const { error: costError } = await supabase.from("store_product_costs").upsert(
        { sku: product.sku, cost_price: costPrice, updated_at: updatedAt },
        { onConflict: "sku" },
      );
      if (costError) throw new Error(costError.message);
    }
    return;
  }

  throw new Error(`Unsupported offline change: ${row.entity_type}`);
}

export interface SyncResult {
  pushed: number;
  failed: number;
  skipped: number;
}

export interface DrainSyncOptions {
  force?: boolean;
  onProgress?: (remaining: number) => void;
}

let running = false;

export async function drainSyncQueue(
  { force = false, onProgress }: DrainSyncOptions = {},
): Promise<SyncResult> {
  if (running || (typeof navigator !== "undefined" && !navigator.onLine)) {
    return { pushed: 0, failed: 0, skipped: 0 };
  }
  running = true;
  const db = getDb();
  let pushed = 0;
  let failed = 0;
  let skipped = 0;

  try {
    const userId = await currentUserId();
    if (!userId) return { pushed: 0, failed: 0, skipped: 0 };
    const manager = await isManager(userId);

    const now = Date.now();
    const queue = (await db.sync_queue.where("status").equals("pending").toArray())
      .filter((r) => force || (r.next_attempt_at ?? 0) <= now)
      .sort((a, b) => a.timestamp - b.timestamp);

    for (let i = 0; i < queue.length; i += 1) {
      const row = queue[i]!;
      onProgress?.(queue.length - i);
      try {
        await pushEntity(row, userId, manager);
        if (row.entity_type === "order" && row.entity_id) {
          const order = await db.orders.where("local_id").equals(row.entity_id).first();
          if (order?.id) await db.orders.update(order.id, { synced: 1 });
        }
        if (row.id) await db.sync_queue.delete(row.id);
        pushed += 1;
      } catch (err) {
        const attempts = (row.retry_count ?? 0) + 1;
        if (row.id) {
          // Stays "pending" on purpose — queued work is never abandoned.
          await db.sync_queue.update(row.id, {
            retry_count: attempts,
            next_attempt_at: Date.now() + backoffFor(attempts),
            last_error: err instanceof Error ? err.message.slice(0, 200) : "Unknown sync error",
          });
        }
        failed += 1;
        if (typeof navigator !== "undefined" && !navigator.onLine) break;
        skipped += queue.length - i - 1;
        break; // stop the pass; the heartbeat retries after the backoff
      }
    }
  } finally {
    running = false;
    onProgress?.(0);
  }

  return { pushed, failed, skipped };
}

/** Pull the shared catalogue and seed missing local products without exposing costs to staff. */
export async function pullRemoteProducts(): Promise<number> {
  const userId = await currentUserId();
  if (!userId) return 0;
  await ensureSeeded();

  const db = getDb();
  const manager = await isManager(userId);
  const localProducts = await db.products.toArray();
  const localBySku = new Map(localProducts.map((product) => [product.sku, product]));
  const localById = new Map(
    localProducts.flatMap((product) => (product.id === undefined ? [] : [[product.id, product] as const])),
  );
  const pendingRows = await db.sync_queue.where("status").equals("pending").toArray();
  const pendingProductSkus = new Set<string>();
  const pendingStockDelta = new Map<string, number>();
  const pendingOrderIds = new Set<string>();

  for (const row of pendingRows) {
    if (row.entity_type === "product_create" || row.entity_type === "product_update") {
      const product = row.payload as { sku?: unknown } | null;
      if (typeof product?.sku === "string") pendingProductSkus.add(product.sku);
    } else if (row.entity_type === "stock_adjustment") {
      const adjustment = row.payload as { product_id?: unknown; delta?: unknown } | null;
      const product = typeof adjustment?.product_id === "number" ? localById.get(adjustment.product_id) : undefined;
      if (product) {
        pendingStockDelta.set(
          product.sku,
          (pendingStockDelta.get(product.sku) ?? 0) + (Number(adjustment?.delta) || 0),
        );
      }
    } else if (row.entity_type === "order" && row.entity_id) {
      pendingOrderIds.add(row.entity_id);
    }
  }

  if (pendingOrderIds.size > 0) {
    const pendingItems = await db.order_items.where("order_id").anyOf([...pendingOrderIds]).toArray();
    for (const item of pendingItems) {
      const product = localById.get(item.product_id);
      if (product) {
        pendingStockDelta.set(
          product.sku,
          (pendingStockDelta.get(product.sku) ?? 0) - item.quantity,
        );
      }
    }
  }

  const { data: existingProducts, error: existingError } = await supabase
    .from("store_products")
    .select("sku");
  if (existingError) throw new Error(existingError.message);
  const existingSkus = new Set((existingProducts ?? []).map((product) => product.sku));
  const missingProducts = localProducts.filter(
    (product) => !existingSkus.has(product.sku) && !pendingProductSkus.has(product.sku),
  );
  if (missingProducts.length > 0) {
    const baselineAt = new Date().toISOString();
    const { error } = await supabase.from("store_products").upsert(
      missingProducts.map((product) =>
        productData(
          {
            ...product,
            stock_quantity: Math.max(
              0,
              product.stock_quantity - (pendingStockDelta.get(product.sku) ?? 0),
            ),
          },
          baselineAt,
        ),
      ),
      { onConflict: "sku" },
    );
    if (error) throw new Error(error.message);
  }

  const { data: remoteProducts, error: productsError } = await supabase
    .from("store_products")
    .select("*")
    .order("sku");
  if (productsError) throw new Error(productsError.message);
  const remoteSkus = new Set((remoteProducts ?? []).map((product) => product.sku));

  let remoteCosts = new Map<string, number>();
  if (manager) {
    const { data: costs, error: costsError } = await supabase
      .from("store_product_costs")
      .select("sku, cost_price");
    if (costsError) throw new Error(costsError.message);
    remoteCosts = new Map((costs ?? []).map((cost) => [cost.sku, cost.cost_price]));

    const missingCosts = localProducts.filter(
      (product) => remoteSkus.has(product.sku) && !remoteCosts.has(product.sku),
    );
    if (missingCosts.length > 0) {
      const { error } = await supabase.from("store_product_costs").upsert(
        missingCosts.map((product) => ({
          sku: product.sku,
          cost_price: product.cost_price,
          updated_at: new Date().toISOString(),
        })),
        { onConflict: "sku" },
      );
      if (error) throw new Error(error.message);
      for (const product of missingCosts) remoteCosts.set(product.sku, product.cost_price);
    }
  }

  const localWrites: Product[] = [];
  for (const remote of remoteProducts ?? []) {
    if (pendingProductSkus.has(remote.sku) || pendingStockDelta.has(remote.sku)) continue;
    const local = localBySku.get(remote.sku);
    const costPrice = manager
      ? (remoteCosts.get(remote.sku) ?? local?.cost_price ?? 0)
      : (local?.cost_price ?? 0);
    localWrites.push({
      ...(local?.id === undefined ? {} : { id: local.id }),
      name: remote.name,
      sku: remote.sku,
      category: remote.category,
      ...(remote.subcategory === null ? {} : { subcategory: remote.subcategory }),
      selling_price: remote.selling_price,
      cost_price: costPrice,
      stock_quantity: remote.stock_quantity,
      min_stock_alert: remote.min_stock_alert,
      is_archived: remote.is_archived,
    });
  }
  if (localWrites.length > 0) await db.products.bulkPut(localWrites);
  return localWrites.length;
}

/**
 * Snapshot of everything held offline. Read by the till's sync panel so staff
 * can see that a long offline stretch is safely stored rather than lost.
 */
export async function queueHealth(): Promise<QueueHealth> {
  const rows = await getDb().sync_queue.where("status").equals("pending").toArray();
  return summarizeQueue(rows);
}
