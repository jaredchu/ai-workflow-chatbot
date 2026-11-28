import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { ChatError } from '../src/errors.mjs';
import { AbuseBudget, edgeClientKey, reservePublicConversation, reserveUpstreamBudget, validateSiteOrigin, verifyTurnstile } from '../worker/src/abuse.mjs';

function storefront(headers = {}, method = 'POST') {
  return new Request('https://store.example/api/chat', { method, headers });
}

function budgetFixture(t, limit) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  const storage = {
    sql: {
      exec(query, ...bindings) {
        const rows = db.prepare(query).all(...bindings);
        return { toArray: () => rows };
      },
    },
    transactionSync(callback) {
      db.exec('BEGIN');
      try {
        const result = callback();
        db.exec('COMMIT');
        return result;
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
  };
  const env = { CHAT_PROVIDER: 'deepseek', CHAT_DAILY_UPSTREAM_LIMIT: limit };
  const object = new AbuseBudget({ storage }, env);
  env.UPSTREAM_BUDGET = {
    idFromName(name) { assert.equal(name, 'global'); return 'singleton'; },
    get(id) {
      assert.equal(id, 'singleton');
      return { fetch: (url, options) => object.fetch(new Request(url, options)) };
    },
  };
  return { db, env };
}

const errorStatus = status => error => error instanceof ChatError && error.status === status;

test('the edge client key groups IPv6 addresses by /64 and keeps distinct IPv4 addresses', () => {
  const key = address => edgeClientKey(storefront({ 'CF-Connecting-IP': address }));
  assert.equal(key('2001:0DB8:0001:0002:0000:0000:0000:0001'), '2001:db8:1:2::/64');
  assert.equal(key('2001:db8:1:2:abcd::8'), '2001:db8:1:2::/64');
  assert.equal(key('2001:db8::2'), '2001:db8:0:0::/64');
  assert.notEqual(key('2001:db8:1:3::1'), key('2001:db8:1:2::1'));
  assert.equal(key('::ffff:192.0.2.1'), key('192.0.2.1'));
  assert.notEqual(key('192.0.2.1'), key('192.0.2.2'));
});

test('concurrent reservations share one daily limit which rolls over at UTC midnight', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-11-28T23:59:59Z') });
  const { env, db } = budgetFixture(t, '3');
  const results = await Promise.allSettled(Array.from({ length: 12 }, () => reserveUpstreamBudget(env)));
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 3);
  assert.ok(results.filter(result => result.status === 'rejected').every(result => errorStatus(429)(result.reason)));
  t.mock.timers.tick(1_000);
  await reserveUpstreamBudget(env);
  assert.deepEqual({ ...db.prepare('SELECT day, used FROM daily_budget').get() }, { day: '2026-11-29', used: 1 });
});

test('budget enforces the default, hard cap, invalid configuration and zero cutoff', async t => {
  const { env, db } = budgetFixture(t);
  await reserveUpstreamBudget(env);
  db.exec('UPDATE daily_budget SET used = 199');
  await reserveUpstreamBudget(env);
  await assert.rejects(reserveUpstreamBudget(env), errorStatus(429));
  env.CHAT_DAILY_UPSTREAM_LIMIT = '9000';
  db.exec('UPDATE daily_budget SET used = 4999');
  await reserveUpstreamBudget(env);
  await assert.rejects(reserveUpstreamBudget(env), errorStatus(429));
  env.CHAT_DAILY_UPSTREAM_LIMIT = '0';
  await assert.rejects(reserveUpstreamBudget(env), errorStatus(429));
  env.CHAT_DAILY_UPSTREAM_LIMIT = 'invalid';
  await assert.rejects(reserveUpstreamBudget(env), errorStatus(503));
});

test('public visitor and shared caps are atomic, separate, and roll over together', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-11-28T23:59:59Z') });
  const { env, db } = budgetFixture(t, '3');
  await reserveUpstreamBudget(env); // Preserve paid usage from before enabling public mode.
  Object.assign(env, {
    CHAT_ACCESS_MODE: 'public', CHAT_DAILY_VISITOR_LIMIT: '1',
    CHAT_DAILY_CONVERSATION_LIMIT: '3', CHAT_DAILY_VISITOR_CONVERSATION_LIMIT: '2',
  });
  const visitorA = 'a'.repeat(64);
  const visitorB = 'b'.repeat(64);
  await assert.rejects(reserveUpstreamBudget(env), errorStatus(503));
  await assert.rejects(reservePublicConversation(env, 'invalid'), errorStatus(503));
  const paid = await Promise.allSettled(Array.from({ length: 8 }, () => reserveUpstreamBudget(env, visitorA)));
  assert.equal(paid.filter(result => result.status === 'fulfilled').length, 1);
  assert.ok(paid.filter(result => result.status === 'rejected').every(result => errorStatus(429)(result.reason)));
  await reserveUpstreamBudget(env, visitorB);
  await assert.rejects(reserveUpstreamBudget(env, 'c'.repeat(64)), errorStatus(429));

  const openings = await Promise.allSettled(Array.from({ length: 8 }, () => reservePublicConversation(env, visitorA)));
  assert.equal(openings.filter(result => result.status === 'fulfilled').length, 2);
  assert.ok(openings.filter(result => result.status === 'rejected').every(result => errorStatus(429)(result.reason)));
  await reservePublicConversation(env, visitorB);
  await assert.rejects(reservePublicConversation(env, 'c'.repeat(64)), errorStatus(429));
  assert.deepEqual(db.prepare('SELECT used FROM daily_budget ORDER BY id').all().map(row => row.used), [3, 3]);

  t.mock.timers.tick(1_000);
  await reserveUpstreamBudget(env, visitorA);
  await reservePublicConversation(env, visitorA);
  assert.deepEqual(db.prepare('SELECT day, used FROM daily_budget ORDER BY id').all()
    .map(row => [row.day, row.used]), [['2026-11-29', 1], ['2026-11-29', 1]]);
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM visitor_budget WHERE day < ?').get('2026-11-29').count, 0);
});

test('only the fully local mode can use chat without a budget binding', async () => {
  await reserveUpstreamBudget({});
  await assert.rejects(reserveUpstreamBudget({ KNOWLEDGE_SOURCE: 'ai-search' }), errorStatus(503));
  await assert.rejects(reserveUpstreamBudget({ CHAT_PROVIDER: 'openai' }), errorStatus(503));
  await assert.rejects(reserveUpstreamBudget({
    CHAT_PROVIDER: 'deepseek', UPSTREAM_BUDGET: { idFromName() { throw new Error('private binding details'); } },
  }), error => errorStatus(503)(error) && !error.message.includes('private binding details'));
});

test('paid and opening budget resets start fresh counters independently and keep their caps', async t => {
  const { env, db } = budgetFixture(t, '1');
  const fresh = budgetFixture(t, '2000');
  const freshOpenings = budgetFixture(t);
  Object.assign(env, { CHAT_ACCESS_MODE: 'public', CHAT_DAILY_VISITOR_CONVERSATION_LIMIT: '1' });
  Object.assign(fresh.env, { CHAT_ACCESS_MODE: 'public', CHAT_DAILY_VISITOR_LIMIT: '200' });
  Object.assign(freshOpenings.env, { CHAT_ACCESS_MODE: 'public', CHAT_DAILY_CONVERSATION_LIMIT: '500', CHAT_DAILY_VISITOR_CONVERSATION_LIMIT: '12' });
  const visitor = 'a'.repeat(64);
  await reserveUpstreamBudget(env, visitor);
  await reservePublicConversation(env, visitor);
  await assert.rejects(reserveUpstreamBudget(env, visitor), errorStatus(429));

  const legacyBudget = env.UPSTREAM_BUDGET.get('singleton');
  const freshBudget = fresh.env.UPSTREAM_BUDGET.get('singleton');
  const openingBudget = freshOpenings.env.UPSTREAM_BUDGET.get('singleton');
  env.CHAT_PAID_BUDGET_EPOCH = 'test-reset';
  env.UPSTREAM_BUDGET = {
    idFromName: name => name,
    get(name) {
      if (name === 'global') return legacyBudget;
      if (name === 'opening:test-reset') return openingBudget;
      assert.equal(name, 'paid:test-reset');
      return freshBudget;
    },
  };
  await reserveUpstreamBudget(env, visitor);
  await assert.rejects(reservePublicConversation(env, visitor), errorStatus(429));
  assert.deepEqual(db.prepare('SELECT used FROM daily_budget ORDER BY id').all().map(row => row.used), [1, 1]);
  assert.equal(fresh.db.prepare('SELECT used FROM daily_budget WHERE id = 1').get().used, 1);

  fresh.db.exec('UPDATE visitor_budget SET used = 199');
  await reserveUpstreamBudget(env, visitor);
  await assert.rejects(reserveUpstreamBudget(env, visitor), errorStatus(429));
  assert.equal(fresh.db.prepare('SELECT used FROM visitor_budget').get().used, 200);

  fresh.db.exec('UPDATE daily_budget SET used = 1999');
  await reserveUpstreamBudget(env, 'b'.repeat(64));
  await assert.rejects(reserveUpstreamBudget(env, 'c'.repeat(64)), errorStatus(429));
  assert.equal(fresh.db.prepare('SELECT used FROM daily_budget WHERE id = 1').get().used, 2000);

  env.CHAT_OPENING_BUDGET_EPOCH = 'test-reset';
  await reservePublicConversation(env, visitor);
  await assert.rejects(reserveUpstreamBudget(env, 'c'.repeat(64)), errorStatus(429));
  assert.equal(freshOpenings.db.prepare('SELECT used FROM daily_budget WHERE id = 2').get().used, 1);
  assert.deepEqual(db.prepare('SELECT used FROM daily_budget ORDER BY id').all().map(row => row.used), [1, 1]);

  freshOpenings.db.exec('UPDATE visitor_budget SET used = 11');
  await reservePublicConversation(env, visitor);
  await assert.rejects(reservePublicConversation(env, visitor), errorStatus(429));
  assert.equal(freshOpenings.db.prepare('SELECT used FROM visitor_budget').get().used, 12);
  freshOpenings.db.exec('UPDATE daily_budget SET used = 499');
  await reservePublicConversation(env, 'b'.repeat(64));
  await assert.rejects(reservePublicConversation(env, 'c'.repeat(64)), errorStatus(429));
  assert.equal(freshOpenings.db.prepare('SELECT used FROM daily_budget WHERE id = 2').get().used, 500);
});

test('mutation origin checks both browser headers and accepts clients without them', () => {
  validateSiteOrigin(storefront());
  validateSiteOrigin(storefront({ origin: 'https://store.example', 'sec-fetch-site': 'same-origin' }));
  for (const headers of [{ origin: 'null' }, { origin: 'https://other.example' }, { 'sec-fetch-site': 'cross-site', origin: 'https://store.example' }]) {
    assert.throws(() => validateSiteOrigin(storefront(headers)), errorStatus(403));
  }
  validateSiteOrigin(storefront({ 'sec-fetch-site': 'cross-site' }, 'GET'));
});

const turnstile = { TURNSTILE_REQUIRED: 'true', TURNSTILE_SECRET_KEY: 'test-only-secret', TURNSTILE_HOSTNAME: 'store.example' };
const verified = { success: true, hostname: 'store.example', action: 'shop-chat' };

test('Turnstile rechecks each submission with the edge IP and rejects a replay', async () => {
  const request = storefront({ 'CF-Connecting-IP': '192.0.2.1', 'X-Forwarded-For': '203.0.113.2' });
  let calls = 0;
  async function siteverify(url, options) {
    assert.equal(url, 'https://challenges.cloudflare.com/turnstile/v0/siteverify');
    assert.equal(options.method, 'POST');
    assert.equal(options.redirect, 'manual');
    assert.ok(options.signal instanceof AbortSignal);
    assert.deepEqual(Object.fromEntries(options.body), { remoteip: '192.0.2.1', secret: 'test-only-secret', response: 'test-token' });
    return Response.json(++calls === 1 ? verified : { success: false, 'error-codes': ['timeout-or-duplicate'] });
  }
  await verifyTurnstile(request, turnstile, 'test-token', siteverify);
  await assert.rejects(verifyTurnstile(request, turnstile, 'test-token', siteverify), errorStatus(403));
  assert.equal(calls, 2);
});

test('Turnstile rejects wrong action or hostname and masks service errors', async () => {
  const request = storefront();
  for (const result of [{ ...verified, hostname: 'other.example' }, { ...verified, action: '' }, { ...verified, success: 'true' }]) {
    await assert.rejects(verifyTurnstile(request, turnstile, 'test-token', async () => Response.json(result)), errorStatus(403));
  }
  for (const responder of [
    () => Response.redirect('https://example.invalid/', 302),
    () => new Response('private failure', { status: 500 }),
    () => new Response('invalid json'),
    () => { throw new Error('test-only-secret'); },
  ]) {
    await assert.rejects(verifyTurnstile(request, turnstile, 'test-token', responder), error =>
      errorStatus(503)(error) && !/private failure|test-token|test-only-secret/.test(error.message));
  }
});

test('disabled verification and invalid inputs never call Siteverify', async () => {
  let calls = 0;
  const checked = (env, token) => verifyTurnstile(storefront(), env, token, () => { calls++; });
  await checked({}, '');
  for (const key of ['TURNSTILE_SECRET_KEY', 'TURNSTILE_HOSTNAME']) {
    await assert.rejects(checked({ ...turnstile, [key]: '' }, 'test-token'), errorStatus(503));
  }
  for (const token of [undefined, ' ', 'a'.repeat(2_049)]) {
    await assert.rejects(checked(turnstile, token), errorStatus(403));
  }
  assert.equal(calls, 0);
});
