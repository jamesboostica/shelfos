import assert from "node:assert/strict";
import { summarizeQueue } from "./sync-queue-health.ts";
import { backoffFor, BASE_BACKOFF_MS, MAX_BACKOFF_MS, STUCK_AFTER_ATTEMPTS } from "./sync-retry-policy.ts";

const now = 1_800_000_000_000;
const summary = summarizeQueue(
  [
    {
      entity_type: "order",
      timestamp: now - 3 * 86_400_000,
      retry_count: 1,
      next_attempt_at: now + 30_000,
      last_error: "Network unavailable",
    },
    {
      entity_type: "stock_adjustment",
      timestamp: now - 86_400_000,
      retry_count: STUCK_AFTER_ATTEMPTS,
      next_attempt_at: now + 60_000,
      last_error: "Permission denied",
    },
  ],
  now,
);

assert.equal(summary.pending, 2);
assert.equal(summary.retrying, 2);
assert.equal(summary.stuck, 1);
assert.equal(summary.oldestDays, 3);
assert.equal(summary.nextRetryAt, now + 30_000);
assert.equal(summary.lastError, "Permission denied");
assert.deepEqual(summary.byType, { order: 1, stock_adjustment: 1 });
assert.equal(backoffFor(1), BASE_BACKOFF_MS);
assert.equal(backoffFor(2), BASE_BACKOFF_MS * 2);
assert.equal(backoffFor(100), MAX_BACKOFF_MS);
console.log("Offline queue health and retry policy passed.");