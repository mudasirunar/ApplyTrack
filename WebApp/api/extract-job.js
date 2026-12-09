import { applyCorsHeaders, isOriginAllowed, requireFirebaseAuth } from './_lib/auth.js';
import { fetchAndExtractJob } from './_lib/jobExtractor.js';

export default async function handler(req, res) {
  applyCorsHeaders(req, res);

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed. Use POST.' });
  }

  const origin = req.headers?.origin;
  if (origin && !isOriginAllowed(origin)) {
    return res.status(403).json({ ok: false, error: 'Origin not allowed.' });
  }

  try {
    await requireFirebaseAuth(req);
  } catch (err) {
    return res.status(err.statusCode || 401).json({
      ok: false,
      error: err.message || 'Authentication required.'
    });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      return res.status(400).json({ ok: false, error: 'Invalid JSON request body.' });
    }
  }

  const rawUrl = body?.url;
  if (!rawUrl || typeof rawUrl !== 'string') {
    return res.status(400).json({ ok: false, error: 'Missing "url" field in request body.' });
  }

  try {
    const result = await fetchAndExtractJob(rawUrl);
    return res.status(200).json(result);
  } catch (err) {
    return res.status(400).json({
      ok: false,
      error: err.message || 'Invalid job URL.'
    });
  }
}
