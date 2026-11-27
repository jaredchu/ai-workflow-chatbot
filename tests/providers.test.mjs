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
    config: { store: false, max_completion_tokens: 600 } },
  { name: 'deepseek', keyName: 'DEEPSEEK_API_KEY', url: 'https://api.deepseek.com/chat/completions',
    config: { thinking: { type: 'disabled' }, max_tokens: 600 } },
];

for (const { name, keyName, url, config } of liveCases) {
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
}

test('upstream rate limit becomes a safe retryable local error', async () => {
  const provider = selectProvider({ CHAT_PROVIDER: 'openai', CHAT_MODEL: 'example-model', OPENAI_API_KEY: 'example-key' },
    async () => Response.json({ error: 'upstream-only details' }, { status: 429 }));
  await assert.rejects(() => provider.complete(transcript), error => {
    assert.equal(error.status, 503);
    assert.equal(error.retryable, true);
    assert.doesNotMatch(error.message, /upstream-only|example-key/);
    return true;
  });
});

test('choosing a live adapter requires explicit model and provider key', () => {
  assert.throws(() => selectProvider({ CHAT_PROVIDER: 'openai' }), /OPENAI_API_KEY and CHAT_MODEL/);
});
