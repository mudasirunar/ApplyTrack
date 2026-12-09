import crypto from 'node:crypto';

const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedCerts = null;
let cachedCertsExpiresAt = 0;

function base64UrlDecodeToBuffer(str) {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (str.length % 4)) % 4);
  return Buffer.from(padded, 'base64');
}

function parseJsonBase64Url(segment) {
  return JSON.parse(base64UrlDecodeToBuffer(segment).toString('utf8'));
}

async function getGooglePublicCerts() {
  const now = Date.now();
  if (cachedCerts && now < cachedCertsExpiresAt) {
    return cachedCerts;
  }

  const res = await fetch(GOOGLE_CERTS_URL);
  if (!res.ok) {
    throw new Error(`Failed to fetch Firebase public keys (${res.status})`);
  }

  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 3600 * 1000;

  cachedCerts = await res.json();
  cachedCertsExpiresAt = now + maxAgeMs;
  return cachedCerts;
}

/**
 * Verifies a Firebase Auth ID token (RS256 JWT) using Google's public x509 certificates.
 * No Firebase Admin private key is required.
 */
export async function verifyFirebaseIdToken(token, projectId) {
  if (!token || typeof token !== 'string') {
    throw new Error('Missing authentication token');
  }
  if (!projectId) {
    throw new Error('Server FIREBASE_PROJECT_ID is not configured');
  }

  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed JWT token');
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  const header = parseJsonBase64Url(headerB64);
  const payload = parseJsonBase64Url(payloadB64);

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported token algorithm or missing key ID');
  }

  const certs = await getGooglePublicCerts();
  const certPem = certs[header.kid];
  if (!certPem) {
    throw new Error('Unknown token signing key');
  }

  const signedContent = `${headerB64}.${payloadB64}`;
  const signature = base64UrlDecodeToBuffer(signatureB64);

  const isValid = crypto.verify(
    'RSA-SHA256',
    Buffer.from(signedContent, 'utf8'),
    crypto.createPublicKey(certPem),
    signature
  );

  if (!isValid) {
    throw new Error('Invalid token signature');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new Error('Authentication token has expired');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) {
    throw new Error('Token issued-at timestamp is invalid');
  }
  if (payload.aud !== projectId) {
    throw new Error('Token audience mismatch');
  }
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) {
    throw new Error('Token issuer mismatch');
  }
  if (!payload.sub || typeof payload.sub !== 'string') {
    throw new Error('Token missing subject');
  }

  return payload;
}

export function getAllowedOrigins() {
  const configured = process.env.ALLOWED_ORIGINS
    ? process.env.ALLOWED_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean)
    : [];

  return [
    'https://apply-track-web.vercel.app',
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    ...configured
  ];
}

export function isOriginAllowed(origin) {
  if (!origin) return true; // Non-browser clients (Android / curl)
  const allowed = getAllowedOrigins();
  if (allowed.includes(origin)) return true;

  // Allow Vercel preview deployments for this project
  try {
    const parsed = new URL(origin);
    if (
      parsed.protocol === 'https:' &&
      parsed.hostname.endsWith('.vercel.app') &&
      parsed.hostname.includes('apply-track')
    ) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export function applyCorsHeaders(req, res) {
  const origin = req.headers?.origin;
  if (origin && isOriginAllowed(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Max-Age', '86400');
}

export async function requireFirebaseAuth(req) {
  const authHeader = req.headers?.authorization || req.headers?.Authorization || '';
  const match = String(authHeader).match(/^Bearer\s+(.+)$/i);
  if (!match) {
    const err = new Error('Missing Authorization Bearer token');
    err.statusCode = 401;
    throw err;
  }

  const projectId = process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID;
  try {
    return await verifyFirebaseIdToken(match[1].trim(), projectId);
  } catch (err) {
    err.statusCode = 401;
    throw err;
  }
}
