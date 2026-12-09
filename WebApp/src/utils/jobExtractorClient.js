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
    return { ok: false, error: 'Please paste a job posting URL first.' };
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      ok: false,
      error: 'You are currently offline. Connect to the internet to auto-fill from a URL, or enter details manually.'
    };
  }

  const endpoint = import.meta.env.VITE_JOB_EXTRACTOR_URL || '/api/extract-job';
  const currentUser = auth?.currentUser;
  const idToken = currentUser ? await currentUser.getIdToken() : null;

  if (!idToken) {
    return {
      ok: false,
      error: 'Please sign in to use URL auto-fill.'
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
      return {
        ok: false,
        error: payload?.error || `Failed to extract job details (HTTP ${response.status}).`
      };
    }

    return payload;
  } catch {
    return {
      ok: false,
      error: 'Network error while contacting the extractor service. Please try again or enter details manually.'
    };
  }
}
