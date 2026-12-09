import { auth } from './firebase';

const FIELD_LABELS = {
  role: 'Role / Position',
  companyName: 'Company Name',
  platform: 'Platform',
  jobDescription: 'Job Description',
  url: 'URL'
};

export function formatExtractedFieldsSummary(extractedFields = []) {
  if (!Array.isArray(extractedFields) || extractedFields.length === 0) return '';
  return extractedFields.map((key) => FIELD_LABELS[key] || key).join(', ');
}

export async function extractJobFromUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    return { ok: false, error: 'Please paste a job URL first.' };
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
