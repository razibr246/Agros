// Pure Offline Action Sync Queue for rural 2G/3G field resilience.
// Queues marketplace/profile mutations with deterministic Idempotency-Keys and flushes cleanly when online.

export function createIdempotencyKey(prefix = 'agros') {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function enqueueAction(queue = [], action) {
  if (!action || !action.endpoint || !action.op) return queue;
  const item = {
    id: action.id || createIdempotencyKey('q'),
    idempotencyKey: action.idempotencyKey || createIdempotencyKey('idem'),
    endpoint: action.endpoint,
    op: action.op,
    payload: action.payload || {},
    attempts: 0,
    createdAt: action.createdAt || new Date().toISOString(),
  };
  return [...queue, item];
}

export async function flushQueue(queue = [], senderFn) {
  if (!Array.isArray(queue) || queue.length === 0) return { remaining: [], flushed: 0, failed: 0 };
  const remaining = [];
  let flushed = 0;
  let failed = 0;
  for (const item of queue) {
    try {
      const res = await senderFn(item);
      if (res && res.ok) {
        flushed += 1;
      } else {
        failed += 1;
        remaining.push({ ...item, attempts: (item.attempts || 0) + 1 });
      }
    } catch {
      failed += 1;
      remaining.push({ ...item, attempts: (item.attempts || 0) + 1 });
    }
  }
  return { remaining, flushed, failed };
}
