import { STUCK_AFTER_ATTEMPTS } from "./sync-retry-policy";

export interface QueueHealthRow {
  entity_type: string;
  timestamp: number;
  retry_count?: number;
  next_attempt_at?: number;
  last_error?: string;
}

export interface QueueHealth {
  /** Every local change still waiting to reach the cloud. */
  pending: number;
  /** Epoch ms of the oldest pending change, or null when the queue is empty. */
  oldestAt: number | null;
  /** Whole days the oldest pending change has been held on this device. */
  oldestDays: number;
  /** Rows that have failed at least once and remain scheduled for retry. */
  retrying: number;
  /** Rows that have exceeded the manager warning threshold; still retryable. */
  stuck: number;
  /** Next scheduled retry, or null when work is ready now. */
  nextRetryAt: number | null;
  lastError: string | null;
  byType: Record<string, number>;
}

export function summarizeQueue(rows: readonly QueueHealthRow[], now = Date.now()): QueueHealth {
  if (rows.length === 0) {
    return {
      pending: 0,
      oldestAt: null,
      oldestDays: 0,
      retrying: 0,
      stuck: 0,
      nextRetryAt: null,
      lastError: null,
      byType: {},
    };
  }

  let oldestAt = Number.POSITIVE_INFINITY;
  let retrying = 0;
  let stuck = 0;
  let nextRetryAt: number | null = null;
  let latestErrorAt = Number.NEGATIVE_INFINITY;
  let lastError: string | null = null;
  const byType: Record<string, number> = {};

  for (const row of rows) {
    oldestAt = Math.min(oldestAt, row.timestamp);
    byType[row.entity_type] = (byType[row.entity_type] ?? 0) + 1;

    const attempts = row.retry_count ?? 0;
    const retryAt = row.next_attempt_at ?? 0;
    if (attempts > 0) retrying += 1;
    if (attempts >= STUCK_AFTER_ATTEMPTS) stuck += 1;
    if (attempts > 0 && retryAt > now) {
      nextRetryAt = nextRetryAt === null ? retryAt : Math.min(nextRetryAt, retryAt);
    }
    if (row.last_error && retryAt >= latestErrorAt) {
      latestErrorAt = retryAt;
      lastError = row.last_error;
    }
  }

  return {
    pending: rows.length,
    oldestAt,
    oldestDays: Math.floor(Math.max(0, now - oldestAt) / 86_400_000),
    retrying,
    stuck,
    nextRetryAt,
    lastError,
    byType,
  };
}