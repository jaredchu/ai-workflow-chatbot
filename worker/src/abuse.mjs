import { ChatError } from '../../src/errors.mjs';

const siteverifyUrl = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const budgetUrl = 'https://budget/reserve';

function budgetUnavailable() {
  return new ChatError(503, 'The chat budget is temporarily unavailable.', { retryable: true });
}

function dailyLimit(value = '200') {
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value))) throw budgetUnavailable();
  return Math.min(Number(value), 5_000);
}

export class AbuseBudget {
  constructor(ctx, env) {
    this.storage = ctx.storage;
    this.env = env;
  }

  async fetch(request) {
    if (new URL(request.url).pathname !== '/reserve') return new Response(null, { status: 404 });
    if (request.method !== 'POST') return new Response(null, { status: 405 });
    try {
      const limit = dailyLimit(this.env.CHAT_DAILY_UPSTREAM_LIMIT);
      if (limit === 0) return new Response(null, { status: 429 });
      const granted = this.storage.transactionSync(() => {
        const { sql } = this.storage;
        const day = new Date().toISOString().slice(0, 10);
        sql.exec('CREATE TABLE IF NOT EXISTS daily_budget (id INTEGER PRIMARY KEY, day TEXT NOT NULL, used INTEGER NOT NULL)');
        const updated = sql.exec(
          `INSERT INTO daily_budget (id, day, used) VALUES (1, ?, 1)
           ON CONFLICT(id) DO UPDATE SET
             day = excluded.day,
             used = CASE WHEN daily_budget.day = excluded.day THEN daily_budget.used + 1 ELSE 1 END
           WHERE daily_budget.day < excluded.day OR (daily_budget.day = excluded.day AND daily_budget.used < ?)
           RETURNING used`,
          day, limit,
        );
        return updated.toArray().length === 1;
      });
      return new Response(null, { status: granted ? 204 : 429 });
    } catch {
      return new Response(null, { status: 503 });
    }
  }
}

export async function reserveUpstreamBudget(env) {
  if ((env.CHAT_PROVIDER || 'mock') === 'mock' && (env.KNOWLEDGE_SOURCE || 'fixture') === 'fixture') return;
  let status;
  try {
    const namespace = env.UPSTREAM_BUDGET;
    const budget = namespace.get(namespace.idFromName('global'));
    status = (await budget.fetch(budgetUrl, { method: 'POST' })).status;
  } catch {
    throw budgetUnavailable();
  }
  if (status === 429) throw new ChatError(429, 'The daily chat budget has been reached. Try again tomorrow.');
  if (status !== 204) throw budgetUnavailable();
}

export function validateSiteOrigin(request) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return;
  const origin = request.headers.get('Origin');
  if ((origin !== null && origin !== new URL(request.url).origin) || request.headers.get('Sec-Fetch-Site') === 'cross-site') {
    throw new ChatError(403, 'Send this request from the storefront.');
  }
}

export async function verifyTurnstile(request, env, token, fetchImpl = fetch) {
  if (env.TURNSTILE_REQUIRED !== 'true') return;
  const secret = env.TURNSTILE_SECRET_KEY;
  const hostname = env.TURNSTILE_HOSTNAME;
  if (!secret || !hostname) throw new ChatError(503, 'Chat verification is unavailable.');
  if (typeof token !== 'string' || !token.trim() || token.length > 2_048) {
    throw new ChatError(403, 'Complete the storefront verification and try again.');
  }
  const body = new URLSearchParams({ secret, response: token });
  const ip = request.headers.get('CF-Connecting-IP');
  if (ip) body.set('remoteip', ip);
  let result;
  try {
    const response = await fetchImpl(siteverifyUrl, {
      method: 'POST', body, redirect: 'manual', signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) throw new Error();
    result = await response.json();
  } catch {
    throw new ChatError(503, 'Chat verification is temporarily unavailable.', { retryable: true });
  }
  if (result?.success !== true || result.hostname !== hostname || result.action !== 'shop-chat') {
    throw new ChatError(403, 'Complete a new storefront verification and try again.');
  }
}
