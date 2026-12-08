import { ChatError } from '../../src/errors.mjs';

export const limits = Object.freeze({
  maxBodyBytes: 8_192,
  maxTextChars: 1_000,
  maxTurns: 30,
  maxAttempts: 4,
  maxHistoryMessages: 12,
  promptHistoryMessages: 6,
  searchHistoryMessages: 4,
  maxResults: 4,
  maxCatalogCandidates: 12,
  maxChunkChars: 1_200,
  maxEvidenceChars: 4_000,
  maxAnswerChars: 1_500,
});

const providers = { openai: 'OPENAI_API_KEY', deepseek: 'DEEPSEEK_API_KEY' };

// Reads modes from Worker vars and lists missing setup by name only. Secret values are
// never echoed. Live modes never fall back to the mock or the fixture.
export function readSettings(env) {
  const provider = env.CHAT_PROVIDER || 'mock';
  const knowledge = env.KNOWLEDGE_SOURCE || 'fixture';
  const policyPrefix = knowledge === 'markdown-prefix';
  const bankPilotRequested = env.CHAT_BANK_MARKDOWN_PREFIX === 'true';
  const productPrefixRequested = env.CHAT_PRODUCT_MARKDOWN_PREFIX === 'true';
  const aiSearch = knowledge === 'ai-search' || policyPrefix;
  const issues = [];
  if (provider !== 'mock' && !Object.hasOwn(providers, provider)) {
    issues.push('CHAT_PROVIDER must be mock, openai, or deepseek.');
  } else if (provider !== 'mock') {
    if (!env[providers[provider]]) issues.push(`Set the ${providers[provider]} secret.`);
    if (!env.CHAT_MODEL) issues.push(`Set CHAT_MODEL to the exact ${provider} Chat Completions model ID.`);
  }
  if (knowledge !== 'fixture' && !aiSearch) {
    issues.push('KNOWLEDGE_SOURCE must be fixture, ai-search, or markdown-prefix.');
  } else if (aiSearch && typeof env.SUPPORT_SEARCH?.search !== 'function') {
    issues.push('Add the SUPPORT_SEARCH AI Search binding.');
  } else if (knowledge === 'fixture' && typeof env.ASSETS?.fetch !== 'function') {
    issues.push('Add the ASSETS binding for the fixture catalog.');
  }
  if (policyPrefix && (env.STOREFRONT !== 'true' || provider === 'mock')) {
    issues.push('Markdown-prefix mode requires STOREFRONT=true and a live chat provider.');
  }
  if (bankPilotRequested && !policyPrefix) {
    issues.push('Bank Markdown pilot requires KNOWLEDGE_SOURCE=markdown-prefix.');
  }
  if (productPrefixRequested && !policyPrefix) {
    issues.push('Product Markdown lookup requires KNOWLEDGE_SOURCE=markdown-prefix.');
  }
  const upstream = provider !== 'mock' || knowledge !== 'fixture';
  const publicAccess = env.CHAT_ACCESS_MODE === 'public';
  const turnstileRequired = env.TURNSTILE_REQUIRED === 'true';
  const accessRequired = upstream && !publicAccess && env.CHAT_ACCESS_MODE !== 'turnstile';
  if (accessRequired && !env.CHAT_ACCESS_CODE) issues.push('Set the CHAT_ACCESS_CODE secret before enabling paid calls.');
  if (upstream && env.CHAT_ACCESS_MODE === 'turnstile' && !turnstileRequired) issues.push('Enable TURNSTILE_REQUIRED in Turnstile mode.');
  if (publicAccess && turnstileRequired) issues.push('Disable TURNSTILE_REQUIRED in public mode.');
  if (turnstileRequired && !(env.TURNSTILE_SITE_KEY && env.TURNSTILE_SECRET_KEY && env.TURNSTILE_HOSTNAME)) {
    issues.push('Configure the Turnstile site key, secret and allowed hostname.');
  }
  if ((upstream || publicAccess) && !env.UPSTREAM_BUDGET) issues.push('Add the UPSTREAM_BUDGET Durable Object binding.');
  if ((upstream || publicAccess) && typeof env.RATE_LIMITER?.limit !== 'function') {
    issues.push('Add the RATE_LIMITER binding for live chat.');
  }
  if (!env.CONVERSATIONS) issues.push('Add the CONVERSATIONS Durable Object binding.');

  const hours = Number(env.CONVERSATION_TTL_HOURS);
  const ttlHours = Number.isFinite(hours) && hours > 0 ? Math.min(hours, 720) : 24;
  return {
    provider,
    knowledge,
    aiSearch,
    bankMarkdownPrefix: bankPilotRequested && policyPrefix && env.STOREFRONT === 'true' && provider !== 'mock',
    productMarkdownPrefix: productPrefixRequested && policyPrefix && env.STOREFRONT === 'true' && provider !== 'mock',
    websiteFolderFilters: aiSearch && env.WEBSITE_SEARCH_FOLDER_FILTERS === 'true',
    upstream,
    publicAccess,
    accessRequired,
    turnstileRequired,
    issues,
    ttlMs: Math.round(ttlHours * 3_600_000),
    mockFailFirstAttempt: env.MOCK_FAIL_FIRST_ATTEMPT === 'true',
  };
}

export function appError(status, code, message, { retryable = false } = {}) {
  return Object.assign(new ChatError(status, message, { retryable }), { code });
}

export function assertReady(settings) {
  if (settings.issues.length) {
    throw appError(503, 'setup_required', `Live setup is incomplete. ${settings.issues.join(' ')}`);
  }
}

const securityHeaders = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
};

export function json(status, body) {
  return new Response(JSON.stringify(body), { status, headers: securityHeaders });
}

function defaultCode(status) {
  if (status === 429) return 'rate_limited';
  if (status >= 500) return 'upstream_error';
  return 'request_error';
}

export function errorResponse(error) {
  if (error instanceof ChatError) {
    return json(error.status, { error: error.message, code: error.code ?? defaultCode(error.status), retryable: error.retryable });
  }
  return json(500, { error: 'The chat could not process this request.', code: 'internal_error', retryable: false });
}
