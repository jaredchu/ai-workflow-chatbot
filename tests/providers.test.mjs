import assert from 'node:assert/strict';
import { test } from 'node:test';
import { selectProvider } from '../src/providers.mjs';

const transcript = [
  { role: 'user', content: 'How do I export a project?' },
  { role: 'assistant', content: 'Choose CSV under Export project.' },
  { role: 'user', content: 'What if it’s empty?' },
];

test('mock mode does not use fetch even if provider credentials are present', async () => {
  const provider = selectProvider({ OPENAI_API_KEY: 'example', DEEPSEEK_API_KEY: 'example' },
    () => assert.fail('mock must not use network fetch'));
  assert.equal(provider.name, 'mock');
  assert.match(await provider.complete(transcript, { attempt: 2 }), /column headers/);
});

const liveCases = [
  { name: 'openai', keyName: 'OPENAI_API_KEY', url: 'https://api.openai.com/v1/chat/completions',
    config: { store: false, max_completion_tokens: 600 },
    usage: { prompt_tokens: 120, completion_tokens: 12, prompt_tokens_details: { cached_tokens: 0, cache_write_tokens: 80 } },
    counts: { inputTokens: 120, outputTokens: 12, cacheHitTokens: 0, cacheMissTokens: 120, cacheWriteTokens: 80 } },
  { name: 'deepseek', keyName: 'DEEPSEEK_API_KEY', url: 'https://api.deepseek.com/chat/completions',
    config: { thinking: { type: 'disabled' }, max_tokens: 600 },
    usage: { prompt_tokens: 120, completion_tokens: 12, prompt_cache_hit_tokens: 100, prompt_cache_miss_tokens: 20 },
    counts: { inputTokens: 120, outputTokens: 12, cacheHitTokens: 100, cacheMissTokens: 20 } },
];

for (const { name, keyName, url, config, usage, counts } of liveCases) {
  test(`${name} sends the transcript and uses the matching server key`, async () => {
    let captured;
    const provider = selectProvider({ CHAT_PROVIDER: name, CHAT_MODEL: 'example-model', [keyName]: 'example-key' },
      async (target, request) => {
        captured = { target, request };
        return Response.json({ choices: [{ message: { content: 'Example text.' } }] });
      });
    assert.equal(await provider.complete(transcript), 'Example text.');
    assert.equal(captured.target, url);
    assert.equal(captured.request.headers.Authorization, 'Bearer example-key');
    assert.deepEqual(JSON.parse(captured.request.body), { model: 'example-model', messages: transcript, ...config });
  });

  test(`${name} reports normalized cache usage alongside the existing reply`, async () => {
    const observations = [];
    const provider = selectProvider({ CHAT_PROVIDER: name, CHAT_MODEL: 'example-model', [keyName]: 'example-key' },
      async () => Response.json({ choices: [{ message: { content: 'Example text.' } }], usage }));
    assert.equal(await provider.complete(transcript, { onUsage: event => observations.push(event) }), 'Example text.');
    assert.equal(observations.length, 1);
    const [{ durationMs, ...observation }] = observations;
    assert.ok(Number.isInteger(durationMs) && durationMs >= 0);
    assert.deepEqual(observation, { provider: name, model: 'example-model', outcome: 'success', ...counts });
  });
}

test('invalid or absent usage remains unknown and a broken observer cannot replace a reply', async () => {
  const provider = selectProvider({ CHAT_PROVIDER: 'deepseek', CHAT_MODEL: 'example-model', DEEPSEEK_API_KEY: 'example-key' },
    async () => Response.json({
      choices: [{ message: { content: 'Example text.' } }],
      usage: { prompt_tokens: '120', completion_tokens: 0, prompt_cache_hit_tokens: -1 },
    }));
  let observed;
  const reply = await provider.complete(transcript, {
    onUsage(event) {
      observed = event;
      throw new Error('logger failure');
    },
  });
  assert.equal(reply, 'Example text.');
  assert.deepEqual(
    { input: observed.inputTokens, output: observed.outputTokens, hit: observed.cacheHitTokens, miss: observed.cacheMissTokens },
    { input: null, output: 0, hit: null, miss: null },
  );
});

test('upstream rate limit becomes a safe retryable local error', async () => {
  const provider = selectProvider({ CHAT_PROVIDER: 'openai', CHAT_MODEL: 'example-model', OPENAI_API_KEY: 'example-key' },
    async () => Response.json({ error: 'upstream-only details' }, { status: 429 }));
  const observations = [];
  await assert.rejects(() => provider.complete(transcript, { onUsage: event => observations.push(event) }), error => {
    assert.equal(error.status, 503);
    assert.equal(error.retryable, true);
    assert.doesNotMatch(error.message, /upstream-only|example-key/);
    return true;
  });
  assert.equal(observations.length, 1);
  assert.equal(observations[0].outcome, 'error');
  assert.equal(observations[0].inputTokens, null);
  assert.equal(observations[0].cacheHitTokens, null);
  assert.equal(observations[0].cacheMissTokens, null);
});

test('choosing a live adapter requires explicit model and provider key', () => {
  assert.throws(() => selectProvider({ CHAT_PROVIDER: 'openai' }), /OPENAI_API_KEY and CHAT_MODEL/);
});
