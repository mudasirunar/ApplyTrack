const DEFAULT_MAX_REQUESTS = 12;
const DEFAULT_WINDOW_MS = 60 * 1000;

const requestBuckets = new Map();

function pruneExpired(timestamps, cutoff) {
  let idx = 0;
  while (idx < timestamps.length && timestamps[idx] <= cutoff) {
    idx += 1;
  }
  return idx > 0 ? timestamps.slice(idx) : timestamps;
}

/**
 * In-memory sliding-window rate limiter keyed by authenticated user ID (or IP fallback).
 * Limits burst usage per serverless instance to prevent abuse and protect LLM quota.
 */
export function checkRateLimit(
  key,
  {
    maxRequests = DEFAULT_MAX_REQUESTS,
    windowMs = DEFAULT_WINDOW_MS,
    now = Date.now()
  } = {}
) {
  const bucketKey = String(key || 'anonymous');
  const cutoff = now - windowMs;
  const existing = requestBuckets.get(bucketKey) || [];
  const active = pruneExpired(existing, cutoff);

  if (active.length >= maxRequests) {
    const oldest = active[0];
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    requestBuckets.set(bucketKey, active);
    return {
      allowed: false,
      limit: maxRequests,
      remaining: 0,
      retryAfterSeconds
    };
  }

  active.push(now);
  requestBuckets.set(bucketKey, active);

  // Prevent unbounded map growth on long-lived warm instances
  if (requestBuckets.size > 500) {
    for (const [k, list] of requestBuckets.entries()) {
      const cleaned = pruneExpired(list, cutoff);
      if (cleaned.length === 0) {
        requestBuckets.delete(k);
      } else {
        requestBuckets.set(k, cleaned);
      }
    }
  }

  return {
    allowed: true,
    limit: maxRequests,
    remaining: Math.max(0, maxRequests - active.length),
    retryAfterSeconds: 0
  };
}

export function resetRateLimitStore() {
  requestBuckets.clear();
}
