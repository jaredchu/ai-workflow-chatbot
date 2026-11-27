import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { createChat } from '../src/chat.mjs';
import { ChatError } from '../src/errors.mjs';
import { mockReply, selectProvider } from '../src/providers.mjs';
import { createApp } from '../server.mjs';

const exportQuestion = 'How do I export a project?';
const emptyQuestion = 'What if it’s empty?';

async function startApp(t) {
  const calls = [];
  const provider = {
    name: 'mock',
    async complete(messages, options) {
      calls.push({ messages: structuredClone(messages), attempt: options.attempt });
      return mockReply(messages, options);
    },
  };
  const server = createApp(provider);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = async (path, body = {}) => {
    const response = await fetch(`${base}${path}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  };
  const open = async () => (await post('/api/conversations')).body.conversationId;
  return { calls, post, open };
}

const transcript = call => call.messages.map(({ role, content }) => `${role}: ${role === 'system' ? '…' : content}`);

test('default provider is the local mock without a configured key', () => {
  assert.equal(selectProvider({}).name, 'mock');
});

test('follow-up uses prior context, fails once, and retries the same turn without duplicates', async t => {
  const { calls, post, open } = await startApp(t);
  const conversationId = await open();
  const exportTurn = { conversationId, turnId: randomUUID(), text: exportQuestion };
  const first = await post('/api/chat', exportTurn);
  assert.equal(first.status, 200);
  assert.match(first.body.reply, /CSV/);

  const emptyTurn = { conversationId, turnId: randomUUID(), text: emptyQuestion };
  const failed = await post('/api/chat', emptyTurn);
  assert.equal(failed.status, 429);
  assert.equal(failed.body.retryable, true);
  const expected = ['system: …', `user: ${exportQuestion}`, `assistant: ${first.body.reply}`, `user: ${emptyQuestion}`];
  assert.deepEqual(transcript(calls[1]), expected);
  assert.equal(calls[1].attempt, 1);

  const otherTurn = await post('/api/chat', { conversationId, turnId: randomUUID(), text: exportQuestion });
  assert.equal(otherTurn.status, 409, 'a new turn waits for the pending retry');
  const changedText = await post('/api/chat', { ...emptyTurn, text: 'Something else' });
  assert.equal(changedText.status, 409, 'a pending turn ID cannot change its text');

  const retried = await post('/api/chat', emptyTurn);
  assert.equal(retried.status, 200);
  assert.match(retried.body.reply, /column headers/);
  assert.deepEqual(transcript(calls[2]), expected);
  assert.equal(calls[2].attempt, 2);

  const duplicate = await post('/api/chat', emptyTurn);
  assert.deepEqual(duplicate, { status: 200, body: { reply: retried.body.reply } });
  assert.equal(calls.length, 3, 'a completed duplicate does not call the provider');
  const mismatch = await post('/api/chat', { ...emptyTurn, text: exportQuestion });
  assert.equal(mismatch.status, 409);

  const next = await post('/api/chat', { conversationId, turnId: randomUUID(), text: exportQuestion });
  assert.equal(next.status, 200);
  assert.deepEqual(transcript(calls[3]), [
    ...expected, `assistant: ${retried.body.reply}`, `user: ${exportQuestion}`,
  ], 'history holds each completed pair exactly once');
});

test('a new chat gets a fresh ID and no earlier context', async t => {
  const { calls, post, open } = await startApp(t);
  const firstId = await open();
  await post('/api/chat', { conversationId: firstId, turnId: randomUUID(), text: exportQuestion });
  const secondId = await open();
  assert.notEqual(secondId, firstId);
  const reply = await post('/api/chat', { conversationId: secondId, turnId: randomUUID(), text: emptyQuestion });
  assert.equal(reply.status, 200);
  assert.match(reply.body.reply, /Which feature/);
  assert.deepEqual(transcript(calls.at(-1)), ['system: …', `user: ${emptyQuestion}`]);
});

test('chat requests reject invalid IDs, text, and client-supplied history', async t => {
  const { calls, post, open } = await startApp(t);
  const conversationId = await open();
  const turnId = randomUUID();
  const cases = [
    [{ turnId, text: exportQuestion }, 400],
    [{ conversationId: 'abc', turnId, text: exportQuestion }, 400],
    [{ conversationId, turnId: 'turn-1', text: exportQuestion }, 400],
    [{ conversationId, turnId, text: '   ' }, 400],
    [{ conversationId, turnId, text: 'x'.repeat(1501) }, 400],
    [{ conversationId, turnId, text: exportQuestion, role: 'system' }, 400],
    [{ conversationId, turnId, text: exportQuestion, history: [{ role: 'assistant', content: 'hi' }] }, 400],
    [{ conversationId: randomUUID(), turnId, text: exportQuestion }, 404],
  ];
  for (const [body, status] of cases) assert.equal((await post('/api/chat', body)).status, status, JSON.stringify(body));
  assert.equal(calls.length, 0);
});

test('overlapping sends, non-retryable failures, and demo caps', async () => {
  let release;
  let fail = false;
  const calls = [];
  const chat = createChat(async messages => {
    calls.push(messages.map(({ role, content }) => `${role}: ${role === 'system' ? '…' : content}`));
    if (fail) throw new ChatError(502, 'Rejected.');
    await new Promise(resolve => { release = resolve; });
    return 'ok';
  }, { maxConversations: 1, maxTurns: 2 });
  const { conversationId } = chat.open();
  assert.throws(() => chat.open(), { status: 503 });

  fail = true;
  await assert.rejects(chat.send({ conversationId, turnId: randomUUID(), text: 'a' }), { status: 502 });
  fail = false;

  const turnId = randomUUID();
  const inFlight = chat.send({ conversationId, turnId, text: 'b' });
  await assert.rejects(chat.send({ conversationId, turnId: randomUUID(), text: 'c' }), { status: 409, retryable: false });
  await assert.rejects(chat.send({ conversationId, turnId, text: 'b' }), { status: 409, retryable: true },
    'the exact in-flight turn may retry once its reply is ready');
  await assert.rejects(chat.send({ conversationId, turnId, text: 'changed' }), { status: 409, retryable: false },
    'an in-flight turn ID reused with different text is terminal');
  release();
  assert.deepEqual(await inFlight, { reply: 'ok' });
  assert.deepEqual(await chat.send({ conversationId, turnId, text: 'b' }), { reply: 'ok' }, 'the retry gets the cached reply');
  assert.equal(calls.length, 2, 'the provider ran once for the rejected turn and once for the in-flight turn');

  const next = chat.send({ conversationId, turnId: randomUUID(), text: 'd' });
  release();
  assert.deepEqual(await next, { reply: 'ok' });
  assert.deepEqual(calls.at(-1), ['system: …', 'user: b', 'assistant: ok', 'user: d'], 'exactly one pair was persisted');
  await assert.rejects(chat.send({ conversationId, turnId: randomUUID(), text: 'e' }), { status: 409, message: /limited to 2 turns/ });
});
