import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import crypto from 'node:crypto';
import handler from '../../api/extract-job.js';
import { isOriginAllowed, verifyFirebaseIdToken } from '../../api/_lib/auth.js';
import { resetRateLimitStore } from '../../api/_lib/rateLimit.js';
import { resetExtractCache } from '../../api/_lib/extractCache.js';

const TEST_KEYPAIR = crypto.generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
});

function createMockRes() {
  const headers = {};
  const res = {
    statusCode: 200,
    body: null,
    setHeader(k, v) {
      headers[k.toLowerCase()] = v;
    },
    getHeader(k) {
      return headers[k.toLowerCase()];
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
    end() {
      return this;
    }
  };
  return res;
}

function base64UrlEncode(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function signTestJwt(payload, privateKeyPem, kid = 'test-kid-1') {
  const header = { alg: 'RS256', typ: 'JWT', kid };
  const headerB64 = base64UrlEncode(JSON.stringify(header));
  const payloadB64 = base64UrlEncode(JSON.stringify(payload));
  const signingInput = `${headerB64}.${payloadB64}`;
  const signature = crypto.sign('RSA-SHA256', Buffer.from(signingInput, 'utf8'), privateKeyPem);
  const sigB64 = signature
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  return `${signingInput}.${sigB64}`;
}

describe('api/_lib/auth', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('allows production, localhost, and apply-track preview origins only', () => {
    expect(isOriginAllowed('https://apply-track-web.vercel.app')).toBe(true);
    expect(isOriginAllowed('https://apply-track-staging.vercel.app')).toBe(true);
    expect(isOriginAllowed('https://apply-track-git-staging-unarmudasir.vercel.app')).toBe(true);
    expect(isOriginAllowed('http://localhost:5173')).toBe(true);
    expect(isOriginAllowed('')).toBe(true); // Native Android / non-browser
    expect(isOriginAllowed('https://evil-site.com')).toBe(false);
    expect(isOriginAllowed('https://other-app.vercel.app')).toBe(false);
  });

  it('verifies a valid RS256 Firebase ID token and rejects expired or mismatched tokens', async () => {
    const { publicKey, privateKey } = TEST_KEYPAIR;

    globalThis.fetch = vi.fn(async () => ({
      ok: true,
      headers: { get: () => 'max-age=3600' },
      json: async () => ({ 'test-kid-1': publicKey })
    }));

    const nowSec = Math.floor(Date.now() / 1000);
    const validToken = signTestJwt(
      {
        aud: 'applytrack-test',
        iss: 'https://securetoken.google.com/applytrack-test',
        sub: 'user-123',
        iat: nowSec - 10,
        exp: nowSec + 3600
      },
      privateKey
    );

    const decoded = await verifyFirebaseIdToken(validToken, 'applytrack-test');
    expect(decoded.sub).toBe('user-123');

    const expiredToken = signTestJwt(
      {
        aud: 'applytrack-test',
        iss: 'https://securetoken.google.com/applytrack-test',
        sub: 'user-123',
        iat: nowSec - 7200,
        exp: nowSec - 60
      },
      privateKey
    );
    await expect(verifyFirebaseIdToken(expiredToken, 'applytrack-test')).rejects.toThrow(/expired/i);

    const wrongAudToken = signTestJwt(
      {
        aud: 'other-project',
        iss: 'https://securetoken.google.com/applytrack-test',
        sub: 'user-123',
        iat: nowSec - 10,
        exp: nowSec + 3600
      },
      privateKey
    );
    await expect(verifyFirebaseIdToken(wrongAudToken, 'applytrack-test')).rejects.toThrow(/audience/i);
  });
});

describe('api/extract-job handler', () => {
  const originalFetch = globalThis.fetch;
  const originalProjectId = process.env.FIREBASE_PROJECT_ID;

  beforeEach(() => {
    process.env.FIREBASE_PROJECT_ID = 'applytrack-test';
    resetRateLimitStore();
    resetExtractCache();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    process.env.FIREBASE_PROJECT_ID = originalProjectId;
    resetRateLimitStore();
    resetExtractCache();
    vi.restoreAllMocks();
  });

  it('handles CORS preflight OPTIONS and rejects non-POST methods', async () => {
    const optRes = createMockRes();
    await handler({ method: 'OPTIONS', headers: { origin: 'https://apply-track-staging.vercel.app' } }, optRes);
    expect(optRes.statusCode).toBe(204);
    expect(optRes.getHeader('access-control-allow-origin')).toBe('https://apply-track-staging.vercel.app');

    const getRes = createMockRes();
    await handler({ method: 'GET', headers: {} }, getRes);
    expect(getRes.statusCode).toBe(405);
  });

  it('rejects disallowed origins with 403', async () => {
    const res = createMockRes();
    await handler({ method: 'POST', headers: { origin: 'https://attacker.example' }, body: {} }, res);
    expect(res.statusCode).toBe(403);
  });

  it('rejects missing Authorization Bearer token with 401', async () => {
    const res = createMockRes();
    await handler(
      {
        method: 'POST',
        headers: { origin: 'https://apply-track-web.vercel.app' },
        body: { url: 'https://example.com/job' }
      },
      res
    );
    expect(res.statusCode).toBe(401);
  });

  it('extracts job details for an authenticated POST request', async () => {
    const { publicKey, privateKey } = TEST_KEYPAIR;

    const nowSec = Math.floor(Date.now() / 1000);
    const token = signTestJwt(
      {
        aud: 'applytrack-test',
        iss: 'https://securetoken.google.com/applytrack-test',
        sub: 'user-abc',
        iat: nowSec - 10,
        exp: nowSec + 3600
      },
      privateKey,
      'test-kid-1'
    );

    const sampleHtml = `
      <html>
        <head>
          <script type="application/ld+json">
            {
              "@type": "JobPosting",
              "title": "Backend Engineer",
              "hiringOrganization": { "name": "Vercel" },
              "description": "<p>Build serverless infrastructure and high-performance developer platforms used worldwide.</p>"
            }
          </script>
        </head>
        <body></body>
      </html>
    `;

    globalThis.fetch = vi.fn(async (url) => {
      if (String(url).includes('googleapis.com/robot/v1/metadata')) {
        return {
          ok: true,
          headers: { get: () => 'max-age=3600' },
          json: async () => ({ 'test-kid-1': publicKey })
        };
      }
      return {
        ok: true,
        status: 200,
        url: 'https://vercel.com/careers/backend-engineer',
        headers: { get: () => 'text/html; charset=utf-8' },
        arrayBuffer: async () => new TextEncoder().encode(sampleHtml).buffer
      };
    });

    const res = createMockRes();
    await handler(
      {
        method: 'POST',
        headers: {
          origin: 'https://apply-track-staging.vercel.app',
          authorization: `Bearer ${token}`
        },
        body: { url: 'https://vercel.com/careers/backend-engineer' }
      },
      res
    );

    expect(res.statusCode).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.data.role).toBe('Backend Engineer');
    expect(res.body.data.companyName).toBe('Vercel');
    expect(res.body.data.platform).toBe('Website');
    expect(res.getHeader('x-ratelimit-limit')).toBe('12');
    expect(res.getHeader('x-ratelimit-remaining')).toBe('11');
    expect(res.getHeader('x-cache')).toBe('MISS');
  });

  it('enforces per-user rate limit of 12 requests per minute with 429', async () => {
    const { publicKey, privateKey } = TEST_KEYPAIR;

    const nowSec = Math.floor(Date.now() / 1000);
    const token = signTestJwt(
      {
        aud: 'applytrack-test',
        iss: 'https://securetoken.google.com/applytrack-test',
        sub: 'rate-limit-user',
        iat: nowSec - 10,
        exp: nowSec + 3600
      },
      privateKey,
      'test-kid-1'
    );

    globalThis.fetch = vi.fn(async (url) => {
      if (String(url).includes('googleapis.com/robot/v1/metadata')) {
        return {
          ok: true,
          headers: { get: () => 'max-age=3600' },
          json: async () => ({ 'test-kid-1': publicKey })
        };
      }
      return {
        ok: true,
        status: 200,
        url: 'https://vercel.com/careers/backend-engineer',
        headers: { get: () => 'text/html; charset=utf-8' },
        arrayBuffer: async () =>
          new TextEncoder().encode(
            `<html><head><script type="application/ld+json">{"@type":"JobPosting","title":"SWE","hiringOrganization":{"name":"Vercel"},"description":"Build global serverless platforms and edge networks for developers everywhere."}</script></head><body></body></html>`
          ).buffer
      };
    });

    for (let i = 0; i < 12; i += 1) {
      const res = createMockRes();
      await handler(
        {
          method: 'POST',
          headers: { authorization: `Bearer ${token}` },
          body: { url: 'https://vercel.com/careers/backend-engineer' }
        },
        res
      );
      expect(res.statusCode).toBe(200);
    }

    const blockedRes = createMockRes();
    await handler(
      {
        method: 'POST',
        headers: { authorization: `Bearer ${token}` },
        body: { url: 'https://vercel.com/careers/backend-engineer' }
      },
      blockedRes
    );
    expect(blockedRes.statusCode).toBe(429);
    expect(blockedRes.body.error).toMatch(/too many requests/i);
    expect(Number(blockedRes.getHeader('retry-after'))).toBeGreaterThanOrEqual(1);
  });
});
