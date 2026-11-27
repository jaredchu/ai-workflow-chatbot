import { randomUUID } from 'node:crypto';
import { ChatError } from './errors.mjs';

const system = {
  role: 'system',
  content: 'You are the support assistant for a fictional Workspace app. Project export uses Settings → Export project → CSV. An empty project exports column headers only. State when you lack an answer.',
};
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fields = new Set(['conversationId', 'turnId', 'text']);

function validate(body) {
  if (!body || typeof body !== 'object' || Object.keys(body).some(key => !fields.has(key))) {
    throw new ChatError(400, 'Send only conversationId, turnId, and text.');
  }
  const { conversationId, turnId, text } = body;
  if (typeof conversationId !== 'string' || !uuid.test(conversationId)) {
    throw new ChatError(400, 'Send a valid conversationId. Start a new chat.');
  }
  if (typeof turnId !== 'string' || !uuid.test(turnId)) throw new ChatError(400, 'Send a valid turnId.');
  if (typeof text !== 'string' || !text.trim() || text.length > 1500) {
    throw new ChatError(400, 'Enter a message of 1 to 1500 characters.');
  }
  return { conversationId, turnId, text: text.trim() };
}

export function createChat(complete, { maxConversations = 100, maxTurns = 20 } = {}) {
  // Private in-memory state; history only ever holds completed user/assistant pairs.
  const conversations = new Map();
  const reused = () => new ChatError(409, 'This turn ID was already used with different text.');

  return {
    open() {
      if (conversations.size >= maxConversations) {
        throw new ChatError(503, `The local demo is limited to ${maxConversations} conversations. Restart the server to continue.`);
      }
      const conversationId = randomUUID();
      conversations.set(conversationId, { history: [], completed: new Map(), pending: null, busy: false });
      return { conversationId };
    },
    async send(body) {
      const { conversationId, turnId, text } = validate(body);
      const conversation = conversations.get(conversationId);
      if (!conversation) throw new ChatError(404, 'This conversation was not found. Start a new chat.');

      const done = conversation.completed.get(turnId);
      if (done) {
        if (done.text !== text) throw reused();
        return { reply: done.reply };
      }
      let turn = conversation.pending;
      if (conversation.busy) {
        // Only the exact in-flight turn may retry later (e.g. after a lost response); it then gets the cached reply.
        if (turn && turn.turnId === turnId) {
          if (turn.text !== text) throw reused();
          throw new ChatError(409, 'This message is still being answered. Retry in a moment.', { retryable: true });
        }
        throw new ChatError(409, 'Wait for the current reply before sending another message.');
      }

      if (turn && turn.turnId !== turnId) throw new ChatError(409, 'Retry the failed message or start a new chat.');
      if (turn && turn.text !== text) throw reused();
      if (!turn) {
        if (conversation.completed.size >= maxTurns) {
          throw new ChatError(409, `This demo chat is limited to ${maxTurns} turns. Start a new chat.`);
        }
        turn = conversation.pending = { turnId, text, attempts: 0 };
      }

      turn.attempts += 1;
      conversation.busy = true;
      let reply;
      try {
        const messages = [{ ...system }, ...conversation.history.map(message => ({ ...message })), { role: 'user', content: text }];
        reply = await complete(messages, { attempt: turn.attempts });
        if (typeof reply !== 'string' || !reply.trim()) {
          throw new ChatError(502, 'The provider returned no text. Retry this turn.', { retryable: true });
        }
      } catch (error) {
        if (!(error instanceof ChatError && error.retryable)) conversation.pending = null;
        throw error;
      } finally {
        conversation.busy = false;
      }

      conversation.history.push({ role: 'user', content: text }, { role: 'assistant', content: reply });
      conversation.completed.set(turnId, { text, reply });
      conversation.pending = null;
      return { reply };
    },
  };
}
