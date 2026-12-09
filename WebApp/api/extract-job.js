import { applyCorsHeaders, isOriginAllowed, requireFirebaseAuth } from './_lib/auth.js';
import { fetchAndExtractJob } from './_lib/jobExtractor.js';
import { checkRateLimit } from './_lib/rateLimit.js';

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

  let user;
  try {
    user = await requireFirebaseAuth(req);
  } catch (err) {
    return res.status(err.statusCode || 401).json({
      ok: false,
      error: 'Please sign in to fetch job details from a URL.'
    });
  }

  const rateLimit = checkRateLimit(user?.sub);
  res.setHeader('X-RateLimit-Limit', String(rateLimit.limit));
  res.setHeader('X-RateLimit-Remaining', String(rateLimit.remaining));

  if (!rateLimit.allowed) {
    res.setHeader('Retry-After', String(rateLimit.retryAfterSeconds));
    return res.status(429).json({
      ok: false,
      error: 'Too many requests — please wait a moment and try again.'
    });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      return res.status(400).json({ ok: false, error: 'Invalid request format.' });
    }
  }

  const rawUrl = body?.url;
  if (!rawUrl || typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return res.status(400).json({ ok: false, error: 'Please paste a job URL first.' });
  }

  if (rawUrl.length > 2048) {
    return res.status(400).json({ ok: false, error: 'That URL is too long. Please check the link and try again.' });
  }

  try {
    const result = await fetchAndExtractJob(rawUrl);
    res.setHeader('X-Cache', result?.cached ? 'HIT' : 'MISS');
    return res.status(200).json(result);
  } catch (err) {
    return res.status(400).json({
      ok: false,
      error: err.message || 'Invalid job URL. Please check the link and try again.'
    });
  }
}
