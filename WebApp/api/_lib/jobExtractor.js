import dns from 'node:dns/promises';
import net from 'node:net';

const FETCH_TIMEOUT_MS = 8500;
const MAX_HTML_BYTES = 2 * 1024 * 1024; // 2MB

const NAMED_HTML_ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  bull: '•',
  hellip: '…'
};

export function decodeHtmlEntities(str = '') {
  return String(str)
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&([a-z]+);/gi, (full, name) => NAMED_HTML_ENTITIES[name.toLowerCase()] ?? full);
}

export function stripHtmlToText(html = '') {
  if (!html) return '';
  let text = String(html)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|section|article|h1|h2|h3|h4|h5|h6|tr)>/gi, '\n\n')
    .replace(/<li[^>]*>/gi, '\n• ')
    .replace(/<\/li>/gi, '')
    .replace(/<[^>]+>/g, ' ');

  text = decodeHtmlEntities(text);
  text = text
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return text;
}

export function isPrivateOrReservedIp(ip) {
  if (!ip) return true;
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true; // Link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a >= 224) return true; // Multicast / reserved
    return false;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (lower === '::1' || lower === '::') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true; // ULA
    if (lower.startsWith('fe80:')) return true; // Link-local
    if (lower.startsWith('::ffff:')) {
      return isPrivateOrReservedIp(lower.replace('::ffff:', ''));
    }
    return false;
  }
  return true;
}

export function validateAndNormalizeUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') {
    throw new Error('Please paste a valid job URL.');
  }

  let trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new Error('Please paste a valid job URL.');
  }

  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)) {
    trimmed = `https://${trimmed}`;
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Invalid URL format. Please check the link and try again.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http:// and https:// URLs are supported.');
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    throw new Error('Local or internal URLs are not allowed.');
  }

  if (net.isIP(host) && isPrivateOrReservedIp(host)) {
    throw new Error('Private network IP addresses are not allowed.');
  }

  // Normalize LinkedIn search/collections URLs with ?currentJobId=<id> to the direct job posting URL
  if (host === 'linkedin.com' || host.endsWith('.linkedin.com')) {
    const currentJobId = parsed.searchParams.get('currentJobId');
    if (currentJobId && /^\d+$/.test(currentJobId.trim())) {
      return new URL(`https://www.linkedin.com/jobs/view/${currentJobId.trim()}/`);
    }
  }

  return parsed;
}

async function assertPublicDns(hostname) {
  if (net.isIP(hostname)) {
    if (isPrivateOrReservedIp(hostname)) {
      throw new Error('Target IP address is not publicly reachable.');
    }
    return;
  }

  const records = await dns.lookup(hostname, { all: true });
  if (!records || records.length === 0) {
    throw new Error('Could not resolve domain name.');
  }
  for (const record of records) {
    if (isPrivateOrReservedIp(record.address)) {
      throw new Error('Target domain resolves to a private IP address.');
    }
  }
}

export function detectPlatformFromUrl(urlObj) {
  const host = urlObj.hostname.toLowerCase().replace(/^www\./, '');

  if (host === 'linkedin.com' || host.endsWith('.linkedin.com')) {
    return { platform: 'LinkedIn', customPlatformName: '' };
  }
  if (host === 'indeed.com' || host.endsWith('.indeed.com') || /\.indeed\.[a-z.]+$/.test(host)) {
    return { platform: 'Indeed', customPlatformName: '' };
  }
  if (host.includes('glassdoor.')) {
    return { platform: 'Other', customPlatformName: 'Glassdoor' };
  }
  if (host === 'wellfound.com' || host.endsWith('.wellfound.com') || host === 'angel.co') {
    return { platform: 'Other', customPlatformName: 'Wellfound' };
  }
  if (host.includes('ziprecruiter.')) {
    return { platform: 'Other', customPlatformName: 'ZipRecruiter' };
  }
  if (host.includes('monster.')) {
    return { platform: 'Other', customPlatformName: 'Monster' };
  }
  if (host.includes('dice.com')) {
    return { platform: 'Other', customPlatformName: 'Dice' };
  }
  if (host.includes('simplyhired.')) {
    return { platform: 'Other', customPlatformName: 'SimplyHired' };
  }
  if (host.includes('naukri.')) {
    return { platform: 'Other', customPlatformName: 'Naukri' };
  }
  if (host.includes('rozee.pk')) {
    return { platform: 'Other', customPlatformName: 'Rozee.pk' };
  }

  return { platform: 'Website', customPlatformName: '' };
}

function parseMetaTags(html) {
  const meta = {};
  const metaRegex = /<meta\s+([^>]*?)>/gi;
  let match;
  while ((match = metaRegex.exec(html)) !== null) {
    const attrs = match[1];
    const keyMatch = attrs.match(/(?:property|name)\s*=\s*["']([^"']+)["']/i);
    const contentMatch = attrs.match(/content\s*=\s*["']([^"']*)["']/i);
    if (keyMatch && contentMatch) {
      const key = keyMatch[1].toLowerCase().trim();
      if (!meta[key]) {
        meta[key] = decodeHtmlEntities(contentMatch[1].trim());
      }
    }
  }
  return meta;
}

function findJobPostingInJsonLd(node) {
  if (!node || typeof node !== 'object') return null;
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findJobPostingInJsonLd(item);
      if (found) return found;
    }
    return null;
  }

  const rawType = node['@type'];
  const types = Array.isArray(rawType) ? rawType : [rawType];
  if (types.some((t) => typeof t === 'string' && t.toLowerCase().includes('jobposting'))) {
    return node;
  }

  if (Array.isArray(node['@graph'])) {
    return findJobPostingInJsonLd(node['@graph']);
  }

  return null;
}

function extractJsonLdJobPosting(html) {
  const scriptRegex = /<script[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match;
  while ((match = scriptRegex.exec(html)) !== null) {
    const rawJson = match[1].trim();
    if (!rawJson) continue;
    try {
      const parsed = JSON.parse(rawJson);
      const job = findJobPostingInJsonLd(parsed);
      if (job) return job;
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  }
  return null;
}

function extractTitleTag(html) {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return match ? decodeHtmlEntities(match[1].replace(/\s+/g, ' ').trim()) : '';
}

function extractFirstH1(html) {
  const match = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  return match ? stripHtmlToText(match[1]).replace(/\s+/g, ' ').trim() : '';
}

function extractDescriptionFromHtmlContainers(html) {
  const containerPatterns = [
    /<div[^>]*class=["'][^"']*(?:show-more-less-html__markup|description__text|jobsearch-jobDescriptionText|job-description|jobDescription)[^"']*["'][^>]*>([\s\S]*?)<\/div>/i,
    /<section[^>]*class=["'][^"']*(?:description|job-description)[^"']*["'][^>]*>([\s\S]*?)<\/section>/i,
    /<article[^>]*>([\s\S]*?)<\/article>/i,
    /<main[^>]*>([\s\S]*?)<\/main>/i
  ];

  for (const pattern of containerPatterns) {
    const match = html.match(pattern);
    if (match && match[1]) {
      const cleaned = stripHtmlToText(match[1]);
      if (cleaned.length >= 80) {
        return cleaned.slice(0, 8000);
      }
    }
  }
  return '';
}

function parseTitleHeuristics(rawTitle, platform) {
  if (!rawTitle) return { role: '', companyName: '' };

  let title = rawTitle
    .replace(/\s*\|\s*(LinkedIn|Indeed(\.com)?|Glassdoor|Wellfound|Greenhouse|Lever|Workday)\s*$/i, '')
    .trim();

  // LinkedIn pattern: "Acme Corp hiring Senior Frontend Engineer in Remote"
  const hiringMatch = title.match(/^(.+?)\s+hiring\s+(.+?)(?:\s+in\s+.+)?$/i);
  if (hiringMatch) {
    return {
      companyName: hiringMatch[1].trim(),
      role: hiringMatch[2].trim()
    };
  }

  // Pattern: "Role at Company"
  const atMatch = title.match(/^(.+?)\s+at\s+(.+?)$/i);
  if (atMatch && atMatch[1].length > 2 && atMatch[2].length > 1) {
    return {
      role: atMatch[1].trim(),
      companyName: atMatch[2].trim()
    };
  }

  // Pattern: "Role - Company" or "Role — Company"
  const dashParts = title.split(/\s+[-–—]\s+/);
  if (dashParts.length >= 2) {
    if (platform === 'Indeed' && dashParts.length >= 3) {
      return {
        role: dashParts[0].trim(),
        companyName: dashParts[1].trim()
      };
    }
    return {
      role: dashParts[0].trim(),
      companyName: dashParts[1].trim()
    };
  }

  return { role: title, companyName: '' };
}

function isBlockedPage(status, html, finalUrl) {
  const lowerUrl = (finalUrl || '').toLowerCase();
  const lowerHtml = (html || '').toLowerCase();

  if (status === 401 || status === 403 || status === 429 || status === 999) {
    return 'The target site blocked automated access.';
  }
  if (lowerUrl.includes('linkedin.com/authwall') || lowerUrl.includes('linkedin.com/login')) {
    return 'LinkedIn requires sign-in to view this job posting.';
  }
  if (
    lowerHtml.includes('cf-browser-verification') ||
    lowerHtml.includes('just a moment...') ||
    lowerHtml.includes('enable javascript and cookies to continue')
  ) {
    return 'The site is protected by anti-bot verification (Cloudflare).';
  }
  return null;
}

export function extractJobFromHtml(html, finalUrl) {
  const urlObj = new URL(finalUrl);
  const { platform, customPlatformName } = detectPlatformFromUrl(urlObj);

  const jsonLd = extractJsonLdJobPosting(html);
  const meta = parseMetaTags(html);
  const pageTitle = extractTitleTag(html);
  const h1Text = extractFirstH1(html);

  let role = '';
  let companyName = '';
  let jobDescription = '';

  // 1. Structured schema.org/JobPosting
  if (jsonLd) {
    if (typeof jsonLd.title === 'string') {
      role = decodeHtmlEntities(jsonLd.title.trim());
    }
    if (jsonLd.hiringOrganization) {
      if (typeof jsonLd.hiringOrganization === 'string') {
        companyName = decodeHtmlEntities(jsonLd.hiringOrganization.trim());
      } else if (typeof jsonLd.hiringOrganization.name === 'string') {
        companyName = decodeHtmlEntities(jsonLd.hiringOrganization.name.trim());
      }
    }
    if (typeof jsonLd.description === 'string') {
      jobDescription = stripHtmlToText(jsonLd.description).slice(0, 8000);
    }
  }

  // 2. OpenGraph / Meta / Title fallbacks
  const candidateTitle = meta['og:title'] || meta['twitter:title'] || pageTitle;
  const parsedFromTitle = parseTitleHeuristics(candidateTitle, platform);

  if (!role) {
    role = parsedFromTitle.role || h1Text || '';
  }
  if (!companyName) {
    const ogSite = meta['og:site_name'] || '';
    const genericSites = ['linkedin', 'indeed', 'glassdoor', 'wellfound', 'greenhouse', 'lever', 'workday'];
    const usableOgSite = genericSites.includes(ogSite.toLowerCase()) ? '' : ogSite;
    companyName = parsedFromTitle.companyName || usableOgSite || '';
  }
  if (!jobDescription) {
    const containerDesc = extractDescriptionFromHtmlContainers(html);
    jobDescription = containerDesc || meta['og:description'] || meta['description'] || '';
    jobDescription = jobDescription.slice(0, 8000).trim();
  }

  const data = {
    role: role || '',
    companyName: companyName || '',
    platform,
    customPlatformName,
    jobDescription: jobDescription || '',
    url: finalUrl
  };

  const trackableFields = [
    { key: 'role', label: 'Role / Position' },
    { key: 'companyName', label: 'Company Name' },
    { key: 'platform', label: 'Platform' },
    { key: 'jobDescription', label: 'Job Description' },
    { key: 'url', label: 'URL' }
  ];

  const extractedFields = trackableFields.filter((f) => Boolean(data[f.key])).map((f) => f.key);
  const missingFields = trackableFields.filter((f) => !data[f.key]).map((f) => f.label);

  return {
    data,
    extractedFields,
    missingFields,
    partial: missingFields.length > 0
  };
}

export async function fetchAndExtractJob(rawUrl) {
  const urlObj = validateAndNormalizeUrl(rawUrl);
  await assertPublicDns(urlObj.hostname);

  const { platform, customPlatformName } = detectPlatformFromUrl(urlObj);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const response = await fetch(urlObj.toString(), {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9'
      }
    });

    const finalUrl = response.url || urlObj.toString();
    const contentType = (response.headers.get('content-type') || '').toLowerCase();

    if (contentType && !contentType.includes('text/html') && !contentType.includes('application/xhtml+xml')) {
      return {
        ok: true,
        partial: true,
        data: {
          role: '',
          companyName: '',
          platform,
          customPlatformName,
          jobDescription: '',
          url: finalUrl
        },
        extractedFields: ['platform', 'url'],
        missingFields: ['Role / Position', 'Company Name', 'Job Description'],
        warning: 'This link did not return a webpage. URL and Platform were filled — please enter the rest manually.'
      };
    }

    const rawBuffer = await response.arrayBuffer();
    const html = new TextDecoder('utf-8').decode(rawBuffer.slice(0, MAX_HTML_BYTES));

    const blockReason = isBlockedPage(response.status, html, finalUrl);
    if (blockReason) {
      return {
        ok: true,
        partial: true,
        data: {
          role: '',
          companyName: '',
          platform,
          customPlatformName,
          jobDescription: '',
          url: urlObj.toString()
        },
        extractedFields: ['platform', 'url'],
        missingFields: ['Role / Position', 'Company Name', 'Job Description'],
        warning: `${blockReason} URL and Platform were filled — please enter the remaining details manually.`
      };
    }

    const extracted = extractJobFromHtml(html, finalUrl);
    let warning = null;
    if (extracted.missingFields.length > 0) {
      warning = `Filled what was available. Could not extract ${extracted.missingFields.join(', ')} — please fill those manually.`;
    }

    return {
      ok: true,
      partial: extracted.partial,
      data: extracted.data,
      extractedFields: extracted.extractedFields,
      missingFields: extracted.missingFields,
      warning
    };
  } catch (err) {
    const isTimeout = err?.name === 'AbortError';
    return {
      ok: true,
      partial: true,
      data: {
        role: '',
        companyName: '',
        platform,
        customPlatformName,
        jobDescription: '',
        url: urlObj.toString()
      },
      extractedFields: ['platform', 'url'],
      missingFields: ['Role / Position', 'Company Name', 'Job Description'],
      warning: isTimeout
        ? 'The job page took too long to respond. URL and Platform were filled — please enter the remaining details manually.'
        : 'Could not reach this job page. URL and Platform were filled — please enter the remaining details manually.'
    };
  } finally {
    clearTimeout(timeout);
  }
}
