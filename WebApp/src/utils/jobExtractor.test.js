import { describe, it, expect } from 'vitest';
import {
  validateAndNormalizeUrl,
  detectPlatformFromUrl,
  extractJobFromHtml,
  isPrivateOrReservedIp
} from '../../api/_lib/jobExtractor.js';

describe('jobExtractor', () => {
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

  it('maps domains to ApplyTrack platforms accurately', () => {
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
    expect(detectPlatformFromUrl(new URL('https://careers.stripe.com/jobs/123'))).toEqual({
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
              "description": "<p>Build <strong>checkout</strong> experiences.</p><ul><li>React</li><li>TypeScript</li></ul>"
            }
          </script>
        </head>
        <body></body>
      </html>
    `;
    const result = extractJobFromHtml(html, 'https://stripe.com/jobs/123');
    expect(result.partial).toBe(false);
    expect(result.data).toEqual({
      role: 'Senior Frontend Engineer',
      companyName: 'Stripe',
      platform: 'Website',
      customPlatformName: '',
      jobDescription: 'Build checkout experiences.\n\n• React\n• TypeScript',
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

  it('reports missing fields when a page has minimal metadata', () => {
    const html = `<html><head><title></title></head><body></body></html>`;
    const result = extractJobFromHtml(html, 'https://boards.greenhouse.io/acme/jobs/1');
    expect(result.partial).toBe(true);
    expect(result.extractedFields).toEqual(['platform', 'url']);
    expect(result.missingFields).toEqual(['Role / Position', 'Company Name', 'Job Description']);
  });
});
