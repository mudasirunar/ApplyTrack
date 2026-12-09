import dns from 'node:dns/promises';
import net from 'node:net';
import { extractJobWithLlm } from './llmExtractor.js';
import { getCachedExtraction, setCachedExtraction } from './extractCache.js';

const FETCH_TIMEOUT_MS = 8500;
const MAX_HTML_BYTES = 2 * 1024 * 1024; // 2MB
const MAX_CLEAN_TEXT_CHARS = 18000;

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

const KNOWN_PLATFORM_RULES = [
  { match: (h) => h === 'glassdoor.com' || h.endsWith('.glassdoor.com') || /(^|\.)glassdoor\.[a-z.]+$/.test(h), name: 'Glassdoor' },
  { match: (h) => h === 'wellfound.com' || h.endsWith('.wellfound.com') || h === 'angel.co', name: 'Wellfound' },
  { match: (h) => /(^|\.)ziprecruiter\.[a-z.]+$/.test(h), name: 'ZipRecruiter' },
  { match: (h) => /(^|\.)monster\.[a-z.]+$/.test(h), name: 'Monster' },
  { match: (h) => h === 'dice.com' || h.endsWith('.dice.com'), name: 'Dice' },
  { match: (h) => /(^|\.)simplyhired\.[a-z.]+$/.test(h), name: 'SimplyHired' },
  { match: (h) => /(^|\.)naukri\.[a-z.]+$/.test(h), name: 'Naukri' },
  { match: (h) => h === 'rozee.pk' || h.endsWith('.rozee.pk'), name: 'Rozee.pk' },
  { match: (h) => h === 'bayt.com' || h.endsWith('.bayt.com'), name: 'Bayt' },
  { match: (h) => h === 'remoteok.com' || h.endsWith('.remoteok.com'), name: 'RemoteOK' },
  { match: (h) => h === 'weworkremotely.com' || h.endsWith('.weworkremotely.com'), name: 'WeWorkRemotely' },
  { match: (h) => h === 'greenhouse.io' || h.endsWith('.greenhouse.io'), name: 'Greenhouse' },
  { match: (h) => h === 'lever.co' || h.endsWith('.lever.co'), name: 'Lever' },
  { match: (h) => h.endsWith('.myworkdayjobs.com') || h === 'myworkdayjobs.com' || h.endsWith('.workday.com'), name: 'Workday' },
  { match: (h) => h === 'ashbyhq.com' || h.endsWith('.ashbyhq.com'), name: 'Ashby' },
  { match: (h) => h === 'workable.com' || h.endsWith('.workable.com'), name: 'Workable' },
  { match: (h) => h === 'smartrecruiters.com' || h.endsWith('.smartrecruiters.com'), name: 'SmartRecruiters' },
  { match: (h) => h === 'bamboohr.com' || h.endsWith('.bamboohr.com'), name: 'BambooHR' },
  { match: (h) => h === 'applytojob.com' || h.endsWith('.applytojob.com'), name: 'JazzHR' },
  { match: (h) => h === 'breezy.hr' || h.endsWith('.breezy.hr'), name: 'Breezy' },
  { match: (h) => h === 'recruitee.com' || h.endsWith('.recruitee.com'), name: 'Recruitee' },
  { match: (h) => h === 'icims.com' || h.endsWith('.icims.com'), name: 'iCIMS' },
  { match: (h) => h === 'jobvite.com' || h.endsWith('.jobvite.com'), name: 'Jobvite' },
  { match: (h) => h === 'taleo.net' || h.endsWith('.taleo.net'), name: 'Taleo' },
  { match: (h) => h === 'instahyre.com' || h.endsWith('.instahyre.com'), name: 'Instahyre' },
  { match: (h) => h === 'internshala.com' || h.endsWith('.internshala.com'), name: 'Internshala' },
  { match: (h) => /(^|\.)foundit\.[a-z.]+$/.test(h), name: 'Foundit' }
];

const JOB_URL_PATH_REGEX =
  /\/(jobs?|careers?|positions?|openings?|vacanc(y|ies)|opportunities|apply|posting|viewjob|requisition|role|hiring)\b/i;

const JOB_KEYWORD_PATTERNS = [
  /\bresponsibilities\b/i,
  /\bqualifications\b/i,
  /\brequirements\b/i,
  /\bwhat you(?:'ll| will) do\b/i,
  /\babout the role\b/i,
  /\bjob description\b/i,
  /\bapply now\b/i,
  /\bapply for this (?:job|role|position)\b/i,
  /\bexperience required\b/i,
  /\bskills required\b/i,
  /\bemployment type\b/i,
  /\bfull[- ]time\b|\bpart[- ]time\b|\binternship\b/i
];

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
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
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

/**
 * Extracts clean readable text from a full HTML document for LLM processing,
 * removing scripts, styles, SVGs, and boilerplate nav/footer chrome while capping length.
 */
export function extractCleanPageText(html = '') {
  if (!html) return '';
  const bodyMatch = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  const rawBody = bodyMatch ? bodyMatch[1] : html;

  const withoutChrome = rawBody
    .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
    .replace(/<footer[\s\S]*?<\/footer>/gi, ' ')
    .replace(/<form[\s\S]*?<\/form>/gi, ' ');

  let cleaned = stripHtmlToText(withoutChrome);
  if (cleaned.length < 120) {
    cleaned = stripHtmlToText(rawBody);
  }
  return cleaned.slice(0, MAX_CLEAN_TEXT_CHARS).trim();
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
    throw new Error('Could not resolve domain name. Please check the URL.');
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
  if (host === 'indeed.com' || host.endsWith('.indeed.com') || /(^|\.)indeed\.[a-z.]+$/.test(host)) {
    return { platform: 'Indeed', customPlatformName: '' };
  }

  for (const rule of KNOWN_PLATFORM_RULES) {
    if (rule.match(host)) {
      return { platform: 'Other', customPlatformName: rule.name };
    }
  }

  return { platform: 'Website', customPlatformName: '' };
}

export function extractLinkedInJobId(urlObj) {
  const host = urlObj.hostname.toLowerCase().replace(/^www\./, '');
  if (host !== 'linkedin.com' && !host.endsWith('.linkedin.com')) return null;

  const queryId = urlObj.searchParams.get('currentJobId');
  if (queryId && /^\d+$/.test(queryId.trim())) return queryId.trim();

  const viewMatch = urlObj.pathname.match(/\/jobs\/view\/(?:[^/?#]*-)?(\d+)/i);
  if (viewMatch) return viewMatch[1];

  return null;
}

function resolvePlatformWithLlm(urlPlatform, llmPlatformName, companyName) {
  // Always trust hostname for LinkedIn, Indeed, and known job boards/ATS
  if (urlPlatform.platform === 'LinkedIn' || urlPlatform.platform === 'Indeed') {
    return urlPlatform;
  }
  if (urlPlatform.platform === 'Other' && urlPlatform.customPlatformName) {
    return urlPlatform;
  }

  const candidate = String(llmPlatformName || '').trim();
  if (!candidate) {
    return { platform: 'Website', customPlatformName: '' };
  }

  const lower = candidate.toLowerCase();
  if (lower === 'website' || lower === 'company website' || lower === 'direct' || lower === 'career page') {
    return { platform: 'Website', customPlatformName: '' };
  }

  // Avoid labeling the hiring company itself as a third-party platform
  if (companyName && lower === companyName.trim().toLowerCase()) {
    return { platform: 'Website', customPlatformName: '' };
  }

  // Never override a non-LinkedIn/non-Indeed hostname to LinkedIn/Indeed
  if (lower === 'linkedin' || lower === 'indeed') {
    return { platform: 'Website', customPlatformName: '' };
  }

  return { platform: 'Other', customPlatformName: candidate };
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

function extractLinkedInGuestFields(html) {
  const roleMatch =
    html.match(/<h2[^>]*class=["'][^"']*top-card-layout__title[^"']*["'][^>]*>([\s\S]*?)<\/h2>/i) ||
    html.match(/<h1[^>]*class=["'][^"']*top-card-layout__title[^"']*["'][^>]*>([\s\S]*?)<\/h1>/i);
  const companyMatch = html.match(
    /<a[^>]*class=["'][^"']*topcard__org-name-link[^"']*["'][^>]*>([\s\S]*?)<\/a>/i
  );
  return {
    role: roleMatch ? stripHtmlToText(roleMatch[1]).replace(/\s+/g, ' ').trim() : '',
    companyName: companyMatch ? stripHtmlToText(companyMatch[1]).replace(/\s+/g, ' ').trim() : ''
  };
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
      const cleaned = stripHtmlToText(match[1].replace(/<form[\s\S]*?<\/form>/gi, ' '));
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
    .replace(/^Job Application for\s+/i, '')
    .replace(/\s*\|\s*(LinkedIn|Indeed(\.com)?|Glassdoor|Wellfound|Greenhouse|Lever|Workday|Ashby|Workable|Careers?)\s*$/i, '')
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

export function hasJobPostingSignals(html, urlObj, jsonLd, cleanText = '') {
  if (jsonLd) return true;

  const { platform } = detectPlatformFromUrl(urlObj);
  if (platform === 'LinkedIn' || platform === 'Indeed' || platform === 'Other') {
    return true;
  }

  if (JOB_URL_PATH_REGEX.test(urlObj.pathname)) {
    return true;
  }

  if (/(?:show-more-less-html__markup|jobsearch-jobDescriptionText|job-description|jobDescription)/i.test(html || '')) {
    return true;
  }

  const sampleText = cleanText || extractCleanPageText(html);
  let keywordHits = 0;
  for (const pattern of JOB_KEYWORD_PATTERNS) {
    if (pattern.test(sampleText)) {
      keywordHits += 1;
      if (keywordHits >= 2) return true;
    }
  }

  return false;
}

function isBlockedPage(status, html, finalUrl) {
  const lowerUrl = (finalUrl || '').toLowerCase();
  const lowerHtml = (html || '').toLowerCase();

  if (status === 401 || status === 403 || status === 429 || status === 999) {
    return 'This site blocked automated access.';
  }
  if (lowerUrl.includes('linkedin.com/authwall') || lowerUrl.includes('linkedin.com/login')) {
    return 'LinkedIn requires sign-in to view this job posting.';
  }
  if (
    lowerHtml.includes('cf-browser-verification') ||
    lowerHtml.includes('just a moment...') ||
    lowerHtml.includes('enable javascript and cookies to continue')
  ) {
    return 'This site is protected by anti-bot verification.';
  }
  return null;
}

function buildFieldSummary(data) {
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
    extractedFields,
    missingFields,
    partial: missingFields.length > 0
  };
}

export function extractJobFromHtml(html, finalUrl) {
  const urlObj = new URL(finalUrl);
  const { platform, customPlatformName } = detectPlatformFromUrl(urlObj);

  const jsonLd = extractJsonLdJobPosting(html);
  const meta = parseMetaTags(html);
  const pageTitle = extractTitleTag(html);
  const h1Text = extractFirstH1(html);
  const cleanText = extractCleanPageText(html);
  const looksLikeJob = hasJobPostingSignals(html, urlObj, jsonLd, cleanText);

  let role = '';
  let companyName = '';
  let jobDescription = '';
  let hasCompleteJsonLd = false;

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

    if (role && companyName && jobDescription.length >= 80) {
      hasCompleteJsonLd = true;
    }
  }

  // 2. OpenGraph / Meta / Title fallbacks (only when the page shows job-posting signals)
  if (looksLikeJob) {
    const candidateTitle = meta['og:title'] || meta['twitter:title'] || pageTitle;
    const parsedFromTitle = parseTitleHeuristics(candidateTitle, platform);

    const linkedInGuest = platform === 'LinkedIn' ? extractLinkedInGuestFields(html) : { role: '', companyName: '' };
    if (!role) {
      role = linkedInGuest.role || parsedFromTitle.role || h1Text || '';
    }
    if (!companyName) {
      const ogSite = meta['og:site_name'] || '';
      const genericSites = [
        'linkedin',
        'indeed',
        'glassdoor',
        'wellfound',
        'greenhouse',
        'lever',
        'workday',
        'ashby',
        'workable',
        'rozee.pk'
      ];
      const usableOgSite = genericSites.includes(ogSite.toLowerCase()) ? '' : ogSite;
      companyName = linkedInGuest.companyName || parsedFromTitle.companyName || usableOgSite || '';
    }
    if (!jobDescription) {
      const containerDesc = extractDescriptionFromHtmlContainers(html);
      jobDescription = containerDesc || meta['og:description'] || meta['description'] || '';
      jobDescription = jobDescription.slice(0, 8000).trim();
    }
  }

  const data = {
    role: role || '',
    companyName: companyName || '',
    platform,
    customPlatformName,
    jobDescription: jobDescription || '',
    url: finalUrl
  };

  const summary = buildFieldSummary(data);

  return {
    data,
    ...summary,
    hasCompleteJsonLd,
    hasJobSignals: looksLikeJob,
    pageTitle: meta['og:title'] || pageTitle || '',
    cleanText
  };
}

export async function fetchAndExtractJob(rawUrl) {
  const urlObj = validateAndNormalizeUrl(rawUrl);
  const cacheKey = urlObj.toString();
  const cached = getCachedExtraction(cacheKey);
  if (cached) {
    return cached;
  }

  await assertPublicDns(urlObj.hostname);

  const urlPlatform = detectPlatformFromUrl(urlObj);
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
    const finalUrlObj = new URL(finalUrl);
    const resolvedUrlPlatform = detectPlatformFromUrl(finalUrlObj);
    const contentType = (response.headers.get('content-type') || '').toLowerCase();

    if (contentType && !contentType.includes('text/html') && !contentType.includes('application/xhtml+xml')) {
      return {
        ok: true,
        partial: true,
        data: {
          role: '',
          companyName: '',
          platform: resolvedUrlPlatform.platform,
          customPlatformName: resolvedUrlPlatform.customPlatformName,
          jobDescription: '',
          url: finalUrl
        },
        extractedFields: ['platform', 'url'],
        missingFields: ['Role / Position', 'Company Name', 'Job Description'],
        warning: 'This link does not point to a webpage. URL and Platform were filled — please enter the rest manually.'
      };
    }

    const rawBuffer = await response.arrayBuffer();
    let html = new TextDecoder('utf-8').decode(rawBuffer.slice(0, MAX_HTML_BYTES));
    let effectiveUrl = finalUrl;

    let blockReason = isBlockedPage(response.status, html, finalUrl);
    if (blockReason) {
      const linkedInJobId = extractLinkedInJobId(urlObj) || extractLinkedInJobId(finalUrlObj);
      if (linkedInJobId) {
        try {
          const guestUrl = `https://www.linkedin.com/jobs-guest/jobs/api/jobPosting/${linkedInJobId}`;
          const guestRes = await fetch(guestUrl, {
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
          const guestBuf = await guestRes.arrayBuffer();
          const guestHtml = new TextDecoder('utf-8').decode(guestBuf.slice(0, MAX_HTML_BYTES));
          const guestBlock = isBlockedPage(guestRes.status, guestHtml, guestRes.url || guestUrl);
          if (!guestBlock && guestHtml.trim().length > 80) {
            html = guestHtml;
            effectiveUrl = `https://www.linkedin.com/jobs/view/${linkedInJobId}/`;
            blockReason = null;
          }
        } catch {
          // Keep original blockReason if guest retry fails
        }
      }
    }

    if (blockReason) {
      return {
        ok: true,
        partial: true,
        data: {
          role: '',
          companyName: '',
          platform: urlPlatform.platform,
          customPlatformName: urlPlatform.customPlatformName,
          jobDescription: '',
          url: urlObj.toString()
        },
        extractedFields: ['platform', 'url'],
        missingFields: ['Role / Position', 'Company Name', 'Job Description'],
        warning: `${blockReason} URL and Platform were filled — please enter the remaining details manually.`
      };
    }

    const extracted = extractJobFromHtml(html, effectiveUrl);

    // Fast exact path: complete schema.org/JobPosting JSON-LD (zero LLM latency/quota)
    if (extracted.hasCompleteJsonLd) {
      const jsonLdResult = {
        ok: true,
        partial: false,
        source: 'json-ld',
        usedAi: false,
        data: extracted.data,
        extractedFields: extracted.extractedFields,
        missingFields: [],
        warning: null
      };
      setCachedExtraction(cacheKey, jsonLdResult);
      if (effectiveUrl && effectiveUrl !== cacheKey) {
        setCachedExtraction(effectiveUrl, jsonLdResult);
      }
      return jsonLdResult;
    }

    // Empty JS-rendered shell check before invoking LLM
    if (extracted.cleanText.length < 80 && !extracted.data.role && !extracted.data.jobDescription) {
      return {
        ok: true,
        partial: true,
        data: {
          role: '',
          companyName: '',
          platform: resolvedUrlPlatform.platform,
          customPlatformName: resolvedUrlPlatform.customPlatformName,
          jobDescription: '',
          url: finalUrl
        },
        extractedFields: ['platform', 'url'],
        missingFields: ['Role / Position', 'Company Name', 'Job Description'],
        warning: 'This page loads its details with JavaScript, so they could not be read automatically. URL and Platform were filled — please enter the rest manually.'
      };
    }

    // Fast non-job pre-check before spending any AI quota on obvious non-job links
    if (!extracted.hasJobSignals) {
      return {
        ok: true,
        partial: true,
        notAJobPosting: true,
        source: 'deterministic',
        usedAi: false,
        data: {
          role: '',
          companyName: '',
          platform: resolvedUrlPlatform.platform,
          customPlatformName: resolvedUrlPlatform.customPlatformName,
          jobDescription: '',
          url: effectiveUrl
        },
        extractedFields: ['url'],
        missingFields: ['Role / Position', 'Company Name', 'Job Description'],
        warning: 'This link does not look like a specific job posting, so unrelated text was skipped. Check the URL or enter details manually.'
      };
    }

    // LLM path: strip code -> pass clean text + URL to Gemini 4 Hydrogen (fallback: Gemini 3.5 Flash-Lite)
    const llmResult = await extractJobWithLlm({
      url: effectiveUrl,
      pageTitle: extracted.pageTitle,
      cleanText: extracted.cleanText
    });

    if (llmResult) {
      if (!llmResult.isJobPosting) {
        return {
          ok: true,
          partial: true,
          notAJobPosting: true,
          source: llmResult.modelUsed,
          usedAi: true,
          data: {
            role: '',
            companyName: '',
            platform: resolvedUrlPlatform.platform,
            customPlatformName: resolvedUrlPlatform.customPlatformName,
            jobDescription: '',
            url: finalUrl
          },
          extractedFields: ['url'],
          missingFields: ['Role / Position', 'Company Name', 'Job Description'],
          warning: 'This link does not look like a specific job posting, so unrelated text was skipped. Check the URL or enter details manually.'
        };
      }

      const mergedRole = llmResult.role || extracted.data.role || '';
      const mergedCompany = llmResult.companyName || extracted.data.companyName || '';
      const mergedDescription =
        llmResult.jobDescription.length >= 40
          ? llmResult.jobDescription
          : extracted.data.jobDescription;

      const finalPlatform = resolvePlatformWithLlm(
        resolvedUrlPlatform,
        llmResult.platformName,
        mergedCompany
      );

      const mergedData = {
        role: mergedRole,
        companyName: mergedCompany,
        platform: finalPlatform.platform,
        customPlatformName: finalPlatform.customPlatformName,
        jobDescription: mergedDescription || '',
        url: effectiveUrl
      };

      const summary = buildFieldSummary(mergedData);
      const warning =
        summary.missingFields.length > 0
          ? `Filled what was available. Could not extract ${summary.missingFields.join(', ')} — please fill those manually.`
          : null;

      const llmPayload = {
        ok: true,
        partial: summary.partial,
        source: llmResult.modelUsed,
        usedAi: true,
        data: mergedData,
        extractedFields: summary.extractedFields,
        missingFields: summary.missingFields,
        warning
      };
      if (!summary.partial) {
        setCachedExtraction(cacheKey, llmPayload);
        if (effectiveUrl && effectiveUrl !== cacheKey) {
          setCachedExtraction(effectiveUrl, llmPayload);
        }
      }
      return llmPayload;
    }

    // Deterministic fallback when GEMINI_API_KEY is not configured or LLM is unavailable
    let warning = null;
    if (extracted.missingFields.length > 0) {
      warning = `Filled what was available. Could not extract ${extracted.missingFields.join(', ')} — please fill those manually.`;
    }

    const detPayload = {
      ok: true,
      partial: extracted.partial,
      source: 'deterministic',
      usedAi: false,
      data: extracted.data,
      extractedFields: extracted.extractedFields,
      missingFields: extracted.missingFields,
      warning
    };
    if (!extracted.partial) {
      setCachedExtraction(cacheKey, detPayload);
      if (effectiveUrl && effectiveUrl !== cacheKey) {
        setCachedExtraction(effectiveUrl, detPayload);
      }
    }
    return detPayload;
  } catch (err) {
    const isTimeout = err?.name === 'AbortError';
    return {
      ok: true,
      partial: true,
      data: {
        role: '',
        companyName: '',
        platform: urlPlatform.platform,
        customPlatformName: urlPlatform.customPlatformName,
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
