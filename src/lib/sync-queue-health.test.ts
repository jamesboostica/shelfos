import { describe, expect, it } from "bun:test";
import { summarizeQueue } from "./sync-queue-health";
import { backoffFor, BASE_BACKOFF_MS, MAX_BACKOFF_MS, STUCK_AFTER_ATTEMPTS } from "./sync-retry-policy";

describe("offline queue retry health", () => {
  it("counts every pending change and exposes the next retry and latest issue", () => {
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

    expect(summary.pending).toBe(2);
    expect(summary.retrying).toBe(2);
    expect(summary.stuck).toBe(1);
    expect(summary.oldestDays).toBe(3);
    expect(summary.nextRetryAt).toBe(now + 30_000);
    expect(summary.lastError).toBe("Permission denied");
    expect(summary.byType).toEqual({ order: 1, stock_adjustment: 1 });
  });

  it("keeps retries bounded and starts with a 30-second wait", () => {
    expect(backoffFor(1)).toBe(BASE_BACKOFF_MS);
    expect(backoffFor(2)).toBe(BASE_BACKOFF_MS * 2);
    expect(backoffFor(100)).toBe(MAX_BACKOFF_MS);
  });
});