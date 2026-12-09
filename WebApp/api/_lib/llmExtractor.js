const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const DEFAULT_PRIMARY_MODEL = 'gemini-4-hydrogen';
const DEFAULT_FALLBACK_MODEL = 'gemini-3.5-flash-lite';
const LLM_TIMEOUT_MS = 10000;
const MAX_PROMPT_TEXT_CHARS = 18000;

const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    isJobPosting: {
      type: 'BOOLEAN',
      description: 'True only if this webpage is a specific job posting or open role listing. False for non-job pages (dashboards, search consoles, login pages, homepages, articles, or generic career indexes).'
    },
    role: {
      type: 'STRING',
      description: 'Clean job title or role name (without company name or location suffix). Empty string if not a job posting or not found.'
    },
    companyName: {
      type: 'STRING',
      description: 'Exact hiring company or organization name. Empty string if not found.'
    },
    jobDescription: {
      type: 'STRING',
      description: 'Complete, readable job description including responsibilities, requirements, qualifications, and benefits. Use clean paragraphs and bullet points ("• "). Do not truncate to a short summary. Empty string if not found.'
    },
    platformName: {
      type: 'STRING',
      description: 'Name of the third-party job board or ATS hosting this posting (e.g., "Greenhouse", "Lever", "Workday", "Ashby", "Workable", "Glassdoor", "Wellfound", "Rozee.pk", "Bayt", "LinkedIn", "Indeed"). Return empty string "" if hosted directly on the hiring company\'s own website.'
    }
  },
  required: ['isJobPosting', 'role', 'companyName', 'jobDescription', 'platformName']
};

function buildExtractionPrompt({ url, pageTitle, cleanText }) {
  const truncatedText = String(cleanText || '').slice(0, MAX_PROMPT_TEXT_CHARS);
  return [
    'You are a precise job-posting data extractor for a job application tracker.',
    'Analyze the URL, page title, and webpage text below and extract structured job application fields.',
    '',
    'Rules:',
    '1. Set "isJobPosting" to false if this page is NOT a specific job posting (for example: Google Search Console, a login/sign-in page, a blog post, a company homepage, a search results page without a single job, or an error page). When false, return empty strings for role, companyName, jobDescription, and platformName.',
    '2. Extract "role" as the clean job title only (strip trailing company names, locations, or site names like "| LinkedIn").',
    '3. Extract "companyName" as the actual hiring organization (never the job board name like LinkedIn, Indeed, Greenhouse, or Lever unless that company itself is hiring).',
    '4. Extract "jobDescription" as ONLY the real job description content (company/role overview, responsibilities, requirements, qualifications, nice-to-haves, compensation/benefits). Strictly EXCLUDE site navigation ("All open roles", breadcrumbs), action buttons ("Apply for this role", "Apply now", "Save", "Share"), and application form fields ("Full name", "Email", "Phone", currency lists, "Upload CV/Resume", "Submit application"). Format cleanly with blank lines between sections and "• " for bullet points. Never invent details not in the text.',
    '5. Extract "platformName" ONLY if the URL or page content shows a third-party job board or ATS (e.g., "Greenhouse", "Lever", "Workday", "Ashby", "Workable", "Glassdoor", "Wellfound", "Rozee.pk", "SmartRecruiters", "LinkedIn", "Indeed"). If it is simply the hiring company\'s own website, return "".',
    '',
    `URL: ${url || ''}`,
    `Page Title: ${pageTitle || ''}`,
    '',
    'Webpage Text:',
    truncatedText
  ].join('\n');
}

async function callGeminiModel({ apiKey, model, prompt }) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), LLM_TIMEOUT_MS);

  try {
    const endpoint = `${GEMINI_API_BASE}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const response = await fetch(endpoint, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [{ text: prompt }]
          }
        ],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: 'application/json',
          responseSchema: RESPONSE_SCHEMA
        }
      })
    });

    if (!response.ok) {
      const err = new Error(`Gemini API returned HTTP ${response.status}`);
      err.statusCode = response.status;
      throw err;
    }

    const payload = await response.json();
    const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText || typeof rawText !== 'string') {
      throw new Error('Gemini API returned an empty response');
    }

    const parsed = JSON.parse(rawText);
    return {
      isJobPosting: Boolean(parsed.isJobPosting),
      role: typeof parsed.role === 'string' ? parsed.role.trim() : '',
      companyName: typeof parsed.companyName === 'string' ? parsed.companyName.trim() : '',
      jobDescription: typeof parsed.jobDescription === 'string' ? parsed.jobDescription.trim().slice(0, 8000) : '',
      platformName: typeof parsed.platformName === 'string' ? parsed.platformName.trim() : '',
      modelUsed: model
    };
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Extracts structured job fields using Gemini (primary: gemini-4-hydrogen, fallback: gemini-3.5-flash-lite).
 * Returns null if GEMINI_API_KEY is not configured or if all model attempts fail.
 */
export async function extractJobWithLlm({ url, pageTitle, cleanText }) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !String(apiKey).trim()) {
    return null;
  }

  const primaryModel = (process.env.GEMINI_MODEL || DEFAULT_PRIMARY_MODEL).trim();
  const fallbackModel = (process.env.GEMINI_FALLBACK_MODEL || DEFAULT_FALLBACK_MODEL).trim();
  const modelsToTry = fallbackModel && fallbackModel !== primaryModel
    ? [primaryModel, fallbackModel]
    : [primaryModel];

  const prompt = buildExtractionPrompt({ url, pageTitle, cleanText });

  for (const model of modelsToTry) {
    try {
      return await callGeminiModel({ apiKey: apiKey.trim(), model, prompt });
    } catch {
      // Automatically try fallback model (e.g., on 429 rate-limit, 503, or timeout)
    }
  }

  return null;
}
