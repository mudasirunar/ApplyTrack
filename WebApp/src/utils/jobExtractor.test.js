import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  validateAndNormalizeUrl,
  detectPlatformFromUrl,
  extractJobFromHtml,
  extractCleanPageText,
  fetchAndExtractJob,
  isPrivateOrReservedIp
} from '../../api/_lib/jobExtractor.js';
import { extractJobWithLlm } from '../../api/_lib/llmExtractor.js';
import { resetExtractCache } from '../../api/_lib/extractCache.js';

describe('jobExtractor', () => {
  const originalFetch = globalThis.fetch;
  const originalApiKey = process.env.GEMINI_API_KEY;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    if (originalApiKey === undefined) {
      delete process.env.GEMINI_API_KEY;
    } else {
      process.env.GEMINI_API_KEY = originalApiKey;
    }
    resetExtractCache();
    vi.restoreAllMocks();
  });

  it('blocks SSRF private, loopback, and non-HTTP URLs', () => {
    expect(() => validateAndNormalizeUrl('http://127.0.0.1/test')).toThrow();
    expect(() => validateAndNormalizeUrl('http://169.254.169.254/latest/meta-data')).toThrow();
    expect(() => validateAndNormalizeUrl('http://localhost:5173')).toThrow();
    expect(() => validateAndNormalizeUrl('ftp://example.com/job')).toThrow();
    expect(isPrivateOrReservedIp('192.168.1.1')).toBe(true);
    expect(isPrivateOrReservedIp('10.0.0.5')).toBe(true);
    expect(isPrivateOrReservedIp('8.8.8.8')).toBe(false);
  });

  it('normalizes URLs missing a scheme to https://', () => {
    const parsed = validateAndNormalizeUrl('linkedin.com/jobs/view/12345');
    expect(parsed.toString()).toBe('https://linkedin.com/jobs/view/12345');
  });

  it('normalizes LinkedIn search URLs with currentJobId to /jobs/view/<id>/', () => {
    const parsed = validateAndNormalizeUrl(
      'https://www.linkedin.com/jobs/search-results/?currentJobId=4498894898&keywords=Software%20Engineer'
    );
    expect(parsed.toString()).toBe('https://www.linkedin.com/jobs/view/4498894898/');
  });

  it('maps hostnames to ApplyTrack platforms strictly by domain (ignoring query params)', () => {
    expect(detectPlatformFromUrl(new URL('https://www.linkedin.com/jobs/view/1'))).toEqual({
      platform: 'LinkedIn',
      customPlatformName: ''
    });
    expect(detectPlatformFromUrl(new URL('https://pk.indeed.com/viewjob?jk=abc'))).toEqual({
      platform: 'Indeed',
      customPlatformName: ''
    });
    expect(detectPlatformFromUrl(new URL('https://www.glassdoor.com/job-listing/123'))).toEqual({
      platform: 'Other',
      customPlatformName: 'Glassdoor'
    });
    expect(detectPlatformFromUrl(new URL('https://boards.greenhouse.io/stripe/jobs/123'))).toEqual({
      platform: 'Other',
      customPlatformName: 'Greenhouse'
    });
    expect(detectPlatformFromUrl(new URL('https://jobs.lever.co/acme/123'))).toEqual({
      platform: 'Other',
      customPlatformName: 'Lever'
    });
    expect(detectPlatformFromUrl(new URL('https://careers.stripe.com/jobs/123?utm_source=linkedin'))).toEqual({
      platform: 'Website',
      customPlatformName: ''
    });
  });

  it('extracts structured schema.org/JobPosting JSON-LD cleanly', () => {
    const html = `
      <html>
        <head>
          <script type="application/ld+json">
            {
              "@context": "https://schema.org",
              "@type": "JobPosting",
              "title": "Senior Frontend Engineer",
              "hiringOrganization": { "@type": "Organization", "name": "Stripe" },
              "description": "<p>Build <strong>checkout</strong> experiences for millions of businesses around the world.</p><ul><li>React</li><li>TypeScript</li></ul>"
            }
          </script>
        </head>
        <body></body>
      </html>
    `;
    const result = extractJobFromHtml(html, 'https://stripe.com/jobs/123');
    expect(result.partial).toBe(false);
    expect(result.hasCompleteJsonLd).toBe(true);
    expect(result.data).toEqual({
      role: 'Senior Frontend Engineer',
      companyName: 'Stripe',
      platform: 'Website',
      customPlatformName: '',
      jobDescription:
        'Build checkout experiences for millions of businesses around the world.\n\n• React\n• TypeScript',
      url: 'https://stripe.com/jobs/123'
    });
    expect(result.missingFields).toEqual([]);
  });

  it('falls back to OpenGraph and LinkedIn title heuristics', () => {
    const html = `
      <html>
        <head>
          <title>Acme Corp hiring Staff Android Developer in Remote | LinkedIn</title>
          <meta property="og:description" content="Work on Jetpack Compose and Kotlin." />
        </head>
        <body></body>
      </html>
    `;
    const result = extractJobFromHtml(html, 'https://www.linkedin.com/jobs/view/999');
    expect(result.partial).toBe(false);
    expect(result.data.role).toBe('Staff Android Developer');
    expect(result.data.companyName).toBe('Acme Corp');
    expect(result.data.platform).toBe('LinkedIn');
    expect(result.data.jobDescription).toBe('Work on Jetpack Compose and Kotlin.');
  });

  it('rejects non-job pages like Google Search Console in deterministic mode', () => {
    const html = `
      <html>
        <head>
          <title>Google Search Console</title>
          <meta property="og:site_name" content="Google Search Console" />
          <meta name="description" content="Search Console tools and reports help you measure your site's Search traffic and performance." />
        </head>
        <body><main><h1>Welcome to Google Search Console</h1><p>Improve your performance on Google Search.</p></main></body>
      </html>
    `;
    const result = extractJobFromHtml(html, 'https://search.google.com/search-console/about');
    expect(result.hasJobSignals).toBe(false);
    expect(result.data.role).toBe('');
    expect(result.data.companyName).toBe('');
    expect(result.data.jobDescription).toBe('');
  });

  it('strips scripts, styles, nav, and footer when preparing clean text for LLM', () => {
    const html = `
      <html>
        <body>
          <nav>Home | About | Login</nav>
          <main>
            <h1>Platform Engineer</h1>
            <script>window.__SECRET__ = 1;</script>
            <style>.a { color: red; }</style>
            <p>We are hiring a Platform Engineer to build distributed systems with Go and Kubernetes across multiple regions.</p>
          </main>
          <footer>Copyright 2026</footer>
        </body>
      </html>
    `;
    const text = extractCleanPageText(html);
    expect(text).toContain('Platform Engineer');
    expect(text).toContain('distributed systems');
    expect(text).not.toContain('window.__SECRET__');
    expect(text).not.toContain('Copyright 2026');
  });

  it('uses gemini-4-hydrogen first and falls back to gemini-3.5-flash-lite on 429', async () => {
    process.env.GEMINI_API_KEY = 'test-key-123';
    const calledUrls = [];

    globalThis.fetch = vi.fn(async (url) => {
      calledUrls.push(String(url));
      if (String(url).includes('gemini-4-hydrogen')) {
        return { ok: false, status: 429 };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      isJobPosting: true,
                      role: 'Junior Software Engineer',
                      companyName: 'TechLabs',
                      jobDescription: 'Build web and mobile apps.\n\n• Write clean TypeScript',
                      platformName: 'Workable'
                    })
                  }
                ]
              }
            }
          ]
        })
      };
    });

    const result = await extractJobWithLlm({
      url: 'https://apply.example.com/jr-swe',
      pageTitle: 'Junior Software Engineer',
      cleanText: 'TechLabs is hiring a Junior Software Engineer.'
    });

    expect(calledUrls[0]).toContain('gemini-4-hydrogen');
    expect(calledUrls[1]).toContain('gemini-3.5-flash-lite');
    expect(result).toMatchObject({
      isJobPosting: true,
      role: 'Junior Software Engineer',
      companyName: 'TechLabs',
      platformName: 'Workable',
      modelUsed: 'gemini-3.5-flash-lite'
    });
  });

  it('rejects obvious non-job pages like Google Search Console before calling Gemini', async () => {
    process.env.GEMINI_API_KEY = 'test-key-123';
    const calledUrls = [];

    globalThis.fetch = vi.fn(async (url) => {
      calledUrls.push(String(url));
      const html = `
        <html>
          <head><title>Google Search Console</title></head>
          <body><main><h1>Google Search Console</h1><p>Measure your site Search traffic and performance, fix issues, and make your site shine in Google Search results.</p></main></body>
        </html>
      `;
      return {
        ok: true,
        status: 200,
        url: 'https://search.google.com/search-console/about',
        headers: { get: () => 'text/html; charset=utf-8' },
        arrayBuffer: async () => new TextEncoder().encode(html).buffer
      };
    });

    const result = await fetchAndExtractJob('https://search.google.com/search-console/about');
    expect(result.ok).toBe(true);
    expect(result.notAJobPosting).toBe(true);
    expect(result.usedAi).toBe(false);
    expect(calledUrls.some((u) => u.includes('generativelanguage.googleapis.com'))).toBe(false);
    expect(result.data.role).toBe('');
    expect(result.warning).toMatch(/does not look like a specific job posting/i);
  });

  it('rejects borderline careers index page when LLM returns isJobPosting: false', async () => {
    process.env.GEMINI_API_KEY = 'test-key-123';

    globalThis.fetch = vi.fn(async (url) => {
      if (String(url).includes('generativelanguage.googleapis.com')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        isJobPosting: false,
                        role: '',
                        companyName: '',
                        jobDescription: '',
                        platformName: ''
                      })
                    }
                  ]
                }
              }
            ]
          })
        };
      }
      const html = `
        <html>
          <head><title>Careers at Acme</title></head>
          <body><main><h1>Life at Acme</h1><p>Explore our teams and culture across engineering, design, and product. Browse all open roles on our careers portal.</p></main></body>
        </html>
      `;
      return {
        ok: true,
        status: 200,
        url: 'https://acme.com/careers',
        headers: { get: () => 'text/html; charset=utf-8' },
        arrayBuffer: async () => new TextEncoder().encode(html).buffer
      };
    });

    const result = await fetchAndExtractJob('https://acme.com/careers');
    expect(result.ok).toBe(true);
    expect(result.notAJobPosting).toBe(true);
    expect(result.usedAi).toBe(true);
    expect(result.data.role).toBe('');
    expect(result.warning).toMatch(/does not look like a specific job posting/i);
  });

  it('retries via LinkedIn guest endpoint when /jobs/view/ returns HTTP 999', async () => {
    const calledUrls = [];
    const guestHtml = `
      <div class="top-card-layout__entity-info">
        <h2 class="top-card-layout__title">Junior Software Engineer</h2>
        <a class="topcard__org-name-link">Systems Limited</a>
      </div>
      <div class="show-more-less-html__markup">
        <p>Join our engineering team to build scalable cloud web applications and APIs with modern JavaScript and TypeScript.</p>
      </div>
    `;

    globalThis.fetch = vi.fn(async (url) => {
      calledUrls.push(String(url));
      if (String(url).includes('/jobs-guest/jobs/api/jobPosting/4498894898')) {
        return {
          ok: true,
          status: 200,
          url: String(url),
          headers: { get: () => 'text/html; charset=utf-8' },
          arrayBuffer: async () => new TextEncoder().encode(guestHtml).buffer
        };
      }
      return {
        ok: false,
        status: 999,
        url: 'https://www.linkedin.com/jobs/view/4498894898/',
        headers: { get: () => 'text/html; charset=utf-8' },
        arrayBuffer: async () => new TextEncoder().encode('<html>Blocked</html>').buffer
      };
    });

    const result = await fetchAndExtractJob(
      'https://www.linkedin.com/jobs/search-results/?currentJobId=4498894898'
    );
    expect(calledUrls[0]).toBe('https://www.linkedin.com/jobs/view/4498894898/');
    expect(calledUrls[1]).toBe('https://www.linkedin.com/jobs-guest/jobs/api/jobPosting/4498894898');
    expect(result.ok).toBe(true);
    expect(result.partial).toBe(false);
    expect(result.data.role).toBe('Junior Software Engineer');
    expect(result.data.companyName).toBe('Systems Limited');
    expect(result.data.platform).toBe('LinkedIn');
    expect(result.data.url).toBe('https://www.linkedin.com/jobs/view/4498894898/');
    expect(result.data.jobDescription).toContain('scalable cloud web applications');
  });

  it('caches complete extractions in server memory and skips repeat fetches', async () => {
    let fetchCount = 0;
    const html = `
      <html>
        <head>
          <script type="application/ld+json">
            {
              "@type": "JobPosting",
              "title": "Staff Software Engineer",
              "hiringOrganization": { "name": "Stripe" },
              "description": "<p>Build global payments infrastructure and reliable distributed APIs for internet businesses.</p>"
            }
          </script>
        </head>
        <body></body>
      </html>
    `;

    globalThis.fetch = vi.fn(async () => {
      fetchCount += 1;
      return {
        ok: true,
        status: 200,
        url: 'https://stripe.com/jobs/listing/staff-swe',
        headers: { get: () => 'text/html; charset=utf-8' },
        arrayBuffer: async () => new TextEncoder().encode(html).buffer
      };
    });

    const first = await fetchAndExtractJob('https://stripe.com/jobs/listing/staff-swe');
    const second = await fetchAndExtractJob('https://stripe.com/jobs/listing/staff-swe');

    expect(fetchCount).toBe(1);
    expect(first.cached).toBeFalsy();
    expect(second.cached).toBe(true);
    expect(second.data.role).toBe('Staff Software Engineer');
  });

  it('prefers clean LLM jobDescription over longer noisy HTML <main> content', async () => {
    process.env.GEMINI_API_KEY = 'test-key-123';
    const noisyHtml = `
      <html>
        <head><title>iOS Developer - Afterrealism</title></head>
        <body>
          <main>
            <p>All open roles</p>
            <h1>iOS Developer (Native)</h1>
            <p>Build native iOS apps with Swift and SwiftUI. Responsibilities include offline maps and sync.</p>
            <p>Requirements: 3+ years Swift experience. Apply for this role. Full name Email Phone AUD USD PKR INR EUR GBP CAD NZD Submit application.</p>
            <form><label>Full name</label><input /><button>Submit application</button></form>
          </main>
        </body>
      </html>
    `;

    globalThis.fetch = vi.fn(async (url) => {
      if (String(url).includes('generativelanguage.googleapis.com')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        isJobPosting: true,
                        role: 'iOS Developer (Native)',
                        companyName: 'Afterrealism',
                        jobDescription: 'Build native iOS apps with Swift and SwiftUI.\n\n• 3+ years Swift experience',
                        platformName: ''
                      })
                    }
                  ]
                }
              }
            ]
          })
        };
      }
      return {
        ok: true,
        status: 200,
        url: 'https://afterrealism.com/careers/ios-developer',
        headers: { get: () => 'text/html; charset=utf-8' },
        arrayBuffer: async () => new TextEncoder().encode(noisyHtml).buffer
      };
    });

    const result = await fetchAndExtractJob('https://afterrealism.com/careers/ios-developer');
    expect(result.ok).toBe(true);
    expect(result.usedAi).toBe(true);
    expect(result.data.jobDescription).toBe('Build native iOS apps with Swift and SwiftUI.\n\n• 3+ years Swift experience');
    expect(result.data.jobDescription).not.toContain('Submit application');
  });

  it('reports missing fields when a page has minimal metadata', () => {
    const html = `<html><head><title></title></head><body></body></html>`;
    const result = extractJobFromHtml(html, 'https://boards.greenhouse.io/acme/jobs/1');
    expect(result.partial).toBe(true);
    expect(result.extractedFields).toEqual(['platform', 'url']);
    expect(result.missingFields).toEqual(['Role / Position', 'Company Name', 'Job Description']);
  });
});
