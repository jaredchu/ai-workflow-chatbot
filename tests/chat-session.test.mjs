import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { displayReply, newChatSession, openedConversation, restoreChatSession } from '../worker/public/chat-session.mjs';

const now = 1_700_000_000_000;
const opening = { conversationId: randomUUID(), expiresAt: now + 30_000, serverTime: now };
const conversation = { conversationId: opening.conversationId, expiresAt: opening.expiresAt, localExpiresAt: opening.expiresAt };
const snapshot = fields => JSON.stringify({ ...newChatSession(), ...fields });

test('the public opening deadline is required for an established browser session', () => {
  assert.deepEqual(openedConversation({ ...opening, token: 'private' }, now), conversation);
  assert.equal(openedConversation({ conversationId: conversation.conversationId }), null);
  assert.equal(openedConversation({ ...opening, conversationId: '/api/chat' }), null);
});

test('the server gives a chat its full lifetime even when a browser clock is ahead', () => {
  const skewedNow = now + 172_800_000;
  const skewedConversation = openedConversation(opening, skewedNow);
  assert.equal(skewedConversation.expiresAt, opening.expiresAt);
  assert.equal(skewedConversation.localExpiresAt, skewedNow + 30_000);
  const raw = snapshot({ conversation: skewedConversation });
  assert.equal(restoreChatSession(raw, skewedNow + 29_999).phase, 'ready');
  assert.equal(restoreChatSession(raw, skewedNow + 30_000).phase, 'expired');
});

test('a saved tab restores a pending turn with the same ID and unmodified text', () => {
  const pending = { turnId: randomUUID(), text: 'A two-line question\nabout shipping.' };
  const original = { ...newChatSession(), conversation, pending };
  assert.deepEqual(restoreChatSession(JSON.stringify(original), now), original);
  assert.equal(restoreChatSession(snapshot({ conversation, pending }), conversation.expiresAt).phase, 'expired');
  assert.deepEqual(restoreChatSession(snapshot({ conversation, pending }), conversation.expiresAt), newChatSession('expired'));
});

test('a reload during the first opening requires an explicit restart', () => {
  const pending = { turnId: randomUUID(), text: 'What does shipping cost?' };
  assert.deepEqual(restoreChatSession(snapshot({ phase: 'opening', pending }), now), {
    ...newChatSession('restart'), pending,
  });
  assert.deepEqual(restoreChatSession('{broken data', now), newChatSession());
});

test('a restored snapshot keeps one copy of a completed turn and only safe display fields', () => {
  const turn = {
    turnId: randomUUID(), text: 'Do you ship to Alaska?',
    result: {
      reply: 'The sample policy covers the contiguous United States.', status: 'answered',
      sources: [
        { title: 'External', url: '//external.example/' },
        { title: 'Unexpected path', url: '/\\external.example/' },
        { title: 'Shipping', url: '/shipping/' },
        { title: 'Off-site Markdown' },
      ],
      cartActions: [{ sku: 'invalid', quantity: 1 }], accessCode: 'private',
    },
  };
  const restored = restoreChatSession(snapshot({ conversation, turns: [turn, turn], pending: turn }), now);
  assert.equal(restored.pending, null);
  assert.equal(restored.turns.length, 1);
  assert.deepEqual(restored.turns[0].result, {
    reply: turn.result.reply, status: 'answered', sources: [
      { title: 'Shipping', url: '/shipping/' }, { title: 'Off-site Markdown' },
    ], cartActions: [],
  });
  assert.equal(displayReply({ reply: 'a'.repeat(1501) }), null);
});
