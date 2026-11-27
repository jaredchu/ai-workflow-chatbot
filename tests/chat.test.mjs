import assert from 'node:assert/strict';
import { test } from 'node:test';
import { selectProvider } from '../src/providers.mjs';
import { createApp } from '../server.mjs';

test('default provider opens a local text chat without a configured key', async t => {
  const provider = selectProvider({});
  assert.equal(provider.name, 'mock');
  const server = createApp(provider);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;
  const response = await fetch(`${base}/api/chat`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: 'How do I export a project?' }),
  });
  assert.equal(response.status, 200);
  assert.match((await response.json()).reply, /CSV/);
});
