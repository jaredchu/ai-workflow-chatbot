import { ChatError } from '../../src/errors.mjs';

const siteverifyUrl = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const visitorHeader = 'x-chat-budget-visitor';
const visitorId = /^[a-f0-9]{64}$/;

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
    const path = new URL(request.url).pathname;
    const publicAccess = this.env.CHAT_ACCESS_MODE === 'public';
    const opening = path === '/open' && publicAccess;
    if (path !== '/reserve' && !opening) return new Response(null, { status: 404 });
    if (request.method !== 'POST') return new Response(null, { status: 405 });
    try {
      const limit = dailyLimit(opening ? this.env.CHAT_DAILY_CONVERSATION_LIMIT ?? '500' : this.env.CHAT_DAILY_UPSTREAM_LIMIT);
      const visitor = publicAccess ? request.headers.get(visitorHeader) : null;
      if (publicAccess && !visitorId.test(visitor ?? '')) return new Response(null, { status: 503 });
      const visitorLimit = publicAccess ? dailyLimit(opening
        ? this.env.CHAT_DAILY_VISITOR_CONVERSATION_LIMIT ?? '12'
        : this.env.CHAT_DAILY_VISITOR_LIMIT ?? '20') : limit;
      if (limit === 0 || visitorLimit === 0) return new Response(null, { status: 429 });
      // ID 1 is the original paid-turn budget. ID 2 counts public openings.
      const budget = opening ? 2 : 1;
      const granted = this.storage.transactionSync(() => {
        const { sql } = this.storage;
        const day = new Date().toISOString().slice(0, 10);
        if (visitor) {
          sql.exec(
            'CREATE TABLE IF NOT EXISTS visitor_budget (budget INTEGER NOT NULL, visitor TEXT NOT NULL, day TEXT NOT NULL, used INTEGER NOT NULL, PRIMARY KEY (budget, visitor))',
          );
          const [usage] = sql.exec('SELECT used FROM visitor_budget WHERE budget = ? AND visitor = ? AND day = ?',
            budget, visitor, day).toArray();
          if (usage?.used >= visitorLimit) return false;
        }
        sql.exec('CREATE TABLE IF NOT EXISTS daily_budget (id INTEGER PRIMARY KEY, day TEXT NOT NULL, used INTEGER NOT NULL)');
        const [updated] = sql.exec(
          `INSERT INTO daily_budget (id, day, used) VALUES (?, ?, 1)
           ON CONFLICT(id) DO UPDATE SET
             day = excluded.day,
             used = CASE WHEN daily_budget.day = excluded.day THEN daily_budget.used + 1 ELSE 1 END
           WHERE daily_budget.day < excluded.day OR (daily_budget.day = excluded.day AND daily_budget.used < ?)
           RETURNING used`,
          budget, day, limit,
        ).toArray();
        if (!updated) return false;
        if (visitor) {
          if (updated.used === 1) sql.exec('DELETE FROM visitor_budget WHERE budget = ? AND day < ?', budget, day);
          sql.exec(
            `INSERT INTO visitor_budget (budget, visitor, day, used) VALUES (?, ?, ?, 1)
             ON CONFLICT(budget, visitor) DO UPDATE SET
               day = excluded.day,
               used = CASE WHEN visitor_budget.day = excluded.day THEN visitor_budget.used + 1 ELSE 1 END`,
            budget, visitor, day,
          );
        }
        return true;
      });
      return new Response(null, { status: granted ? 204 : 429 });
    } catch {
      return new Response(null, { status: 503 });
    }
  }
}

export function edgeClientKey(request) {
  const address = request.headers.get('CF-Connecting-IP') ?? 'unknown';
  if (!address.includes(':')) return address;
  let ipv6;
  try {
    ipv6 = new URL(`http://[${address}]/`).hostname.slice(1, -1);
  } catch {
    return 'unknown';
  }
  const mapped = /^::ffff:([a-f0-9]{1,4}):([a-f0-9]{1,4})$/.exec(ipv6);
  if (mapped) {
    return mapped.slice(1).flatMap(word => {
      const group = Number.parseInt(word, 16);
      return [group >> 8, group & 255];
    }).join('.');
  }
  const [start, end] = ipv6.split('::');
  const head = start ? start.split(':') : [];
  const tail = end ? end.split(':') : [];
  const expanded = [...head, ...Array(8 - head.length - tail.length).fill('0'), ...tail];
  return expanded.slice(0, 4).join(':') + '::/64';
}

export function publicVisitorKey(request, env) {
  try {
    // Store the namespace-derived ID, never the original address.
    return env.UPSTREAM_BUDGET.idFromName(`visitor:${edgeClientKey(request)}`).toString();
  } catch {
    throw budgetUnavailable();
  }
}

export async function reserveUpstreamBudget(env, visitor) {
  if ((env.CHAT_PROVIDER || 'mock') === 'mock' && (env.KNOWLEDGE_SOURCE || 'fixture') === 'fixture') return;
  await reserveBudget(env, '/reserve', visitor, 'The daily chat budget has been reached. Try again tomorrow.');
}

export async function reservePublicConversation(env, visitor) {
  await reserveBudget(env, '/open', visitor, 'The daily limit for starting chats has been reached. Try again tomorrow.');
}

async function reserveBudget(env, path, visitor, limitMessage) {
  let status;
  try {
    const namespace = env.UPSTREAM_BUDGET;
    const paid = path === '/reserve';
    const epoch = paid ? env.CHAT_PAID_BUDGET_EPOCH : env.CHAT_OPENING_BUDGET_EPOCH;
    const name = epoch ? `${paid ? 'paid' : 'opening'}:${epoch}` : 'global';
    const budget = namespace.get(namespace.idFromName(name));
    const headers = visitor ? { [visitorHeader]: visitor } : {};
    status = (await budget.fetch(`https://budget${path}`, { method: 'POST', headers })).status;
  } catch {
    throw budgetUnavailable();
  }
  if (status === 429) throw new ChatError(429, limitMessage);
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
