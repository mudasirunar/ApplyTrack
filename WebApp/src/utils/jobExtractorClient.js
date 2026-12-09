import { auth } from './firebase';

const FIELD_LABELS = {
  role: 'Role / Position',
  companyName: 'Company Name',
  platform: 'Platform',
  jobDescription: 'Job Description',
  url: 'URL'
};

const CLIENT_CACHE_KEY = 'applytrack_url_extract_cache_v1';
const CLIENT_CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes
const CLIENT_CACHE_MAX_ENTRIES = 50;

const memoryCache = new Map();

export function normalizeClientCacheKey(rawUrl) {
  let trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)) {
    trimmed = `https://${trimmed}`;
  }
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (host === 'linkedin.com' || host.endsWith('.linkedin.com')) {
      const currentJobId = parsed.searchParams.get('currentJobId');
      if (currentJobId && /^\d+$/.test(currentJobId.trim())) {
        return `https://www.linkedin.com/jobs/view/${currentJobId.trim()}/`;
      }
    }
    return parsed.toString();
  } catch {
    return trimmed;
  }
}

function readSessionCache() {
  if (typeof sessionStorage === 'undefined') return {};
  try {
    const raw = sessionStorage.getItem(CLIENT_CACHE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeSessionCache(store) {
  if (typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.setItem(CLIENT_CACHE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

function getClientCachedResult(key) {
  if (!key) return null;
  const now = Date.now();

  const memEntry = memoryCache.get(key);
  if (memEntry) {
    if (now < memEntry.expiresAt) {
      return { ...memEntry.value, cached: true };
    }
    memoryCache.delete(key);
  }

  const sessionStore = readSessionCache();
  const sessionEntry = sessionStore[key];
  if (sessionEntry) {
    if (now < sessionEntry.expiresAt) {
      memoryCache.set(key, sessionEntry);
      return { ...sessionEntry.value, cached: true };
    }
    delete sessionStore[key];
    writeSessionCache(sessionStore);
  }

  return null;
}

function setClientCachedResult(key, payload) {
  if (
    !key ||
    !payload ||
    !payload.ok ||
    payload.partial ||
    payload.notAJobPosting ||
    !payload.data?.role ||
    !payload.data?.companyName
  ) {
    return;
  }

  const entry = {
    expiresAt: Date.now() + CLIENT_CACHE_TTL_MS,
    value: payload
  };

  if (memoryCache.has(key)) {
    memoryCache.delete(key);
  } else if (memoryCache.size >= CLIENT_CACHE_MAX_ENTRIES) {
    const oldestKey = memoryCache.keys().next().value;
    if (oldestKey !== undefined) memoryCache.delete(oldestKey);
  }
  memoryCache.set(key, entry);

  const sessionStore = readSessionCache();
  sessionStore[key] = entry;
  const keys = Object.keys(sessionStore);
  if (keys.length > CLIENT_CACHE_MAX_ENTRIES) {
    for (const k of keys.slice(0, keys.length - CLIENT_CACHE_MAX_ENTRIES)) {
      delete sessionStore[k];
    }
  }
  writeSessionCache(sessionStore);
}

export function clearClientExtractCache() {
  memoryCache.clear();
  if (typeof sessionStorage !== 'undefined') {
    try {
      sessionStorage.removeItem(CLIENT_CACHE_KEY);
    } catch {
      // Ignore
    }
  }
}

export function formatExtractedFieldsSummary(extractedFields = []) {
  if (!Array.isArray(extractedFields) || extractedFields.length === 0) return '';
  return extractedFields.map((key) => FIELD_LABELS[key] || key).join(', ');
}

export async function extractJobFromUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    return { ok: false, error: 'Please paste a job URL first.' };
  }

  const cacheKey = normalizeClientCacheKey(trimmed);
  const cached = getClientCachedResult(cacheKey);
  if (cached) {
    return cached;
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      ok: false,
      error: 'No internet connection. Check your network and try again.'
    };
  }

  const endpoint = import.meta.env.VITE_JOB_EXTRACTOR_URL || '/api/extract-job';
  const currentUser = auth?.currentUser;
  const idToken = currentUser ? await currentUser.getIdToken() : null;

  if (!idToken) {
    return {
      ok: false,
      error: 'Please sign in to fetch job details from a URL.'
    };
  }

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`
      },
      body: JSON.stringify({ url: trimmed })
    });

    const payload = await response.json().catch(() => null);
    if (!response.ok || !payload?.ok) {
      if (response.status === 429) {
        return {
          ok: false,
          error: payload?.error || 'Too many requests — please wait a moment and try again.'
        };
      }
      if (response.status === 401) {
        return {
          ok: false,
          error: payload?.error || 'Please sign in to fetch job details from a URL.'
        };
      }
      return {
        ok: false,
        error: payload?.error || 'Could not fetch details from this link. Please try again or enter them manually.'
      };
    }

    setClientCachedResult(cacheKey, payload);
    const finalKey = normalizeClientCacheKey(payload?.data?.url);
    if (finalKey && finalKey !== cacheKey) {
      setClientCachedResult(finalKey, payload);
    }

    return payload;
  } catch {
    const offlineNow = typeof navigator !== 'undefined' && !navigator.onLine;
    return {
      ok: false,
      error: offlineNow
        ? 'No internet connection. Check your network and try again.'
        : 'Could not reach the server. Check your internet connection and try again.'
    };
  }
}
