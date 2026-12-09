const DEFAULT_MAX_ENTRIES = 200;
const DEFAULT_TTL_MS = 30 * 60 * 1000; // 30 minutes

const cacheStore = new Map();

function isCacheableResult(result) {
  return Boolean(
    result &&
    result.ok &&
    !result.partial &&
    !result.notAJobPosting &&
    result.data &&
    result.data.role &&
    result.data.companyName
  );
}

/**
 * Retrieves a cached complete job extraction by canonical URL if still within TTL.
 */
export function getCachedExtraction(key, { now = Date.now() } = {}) {
  if (!key) return null;
  const entry = cacheStore.get(key);
  if (!entry) return null;

  if (now >= entry.expiresAt) {
    cacheStore.delete(key);
    return null;
  }

  // Refresh LRU order
  cacheStore.delete(key);
  cacheStore.set(key, entry);

  return {
    ...entry.value,
    data: { ...entry.value.data },
    extractedFields: [...(entry.value.extractedFields || [])],
    missingFields: [...(entry.value.missingFields || [])],
    cached: true
  };
}

/**
 * Stores a clean, complete extraction result in warm serverless RAM.
 * Partial, blocked, non-job, or error responses are never cached so retries fetch fresh.
 */
export function setCachedExtraction(
  key,
  result,
  { ttlMs = DEFAULT_TTL_MS, maxEntries = DEFAULT_MAX_ENTRIES, now = Date.now() } = {}
) {
  if (!key || !isCacheableResult(result)) return false;

  if (cacheStore.has(key)) {
    cacheStore.delete(key);
  } else if (cacheStore.size >= maxEntries) {
    // Evict oldest entry (FIFO / LRU head)
    const oldestKey = cacheStore.keys().next().value;
    if (oldestKey !== undefined) {
      cacheStore.delete(oldestKey);
    }
  }

  cacheStore.set(key, {
    expiresAt: now + ttlMs,
    value: {
      ...result,
      data: { ...result.data },
      extractedFields: [...(result.extractedFields || [])],
      missingFields: [...(result.missingFields || [])]
    }
  });
  return true;
}

export function resetExtractCache() {
  cacheStore.clear();
}
