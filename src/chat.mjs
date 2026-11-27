import { randomUUID } from 'node:crypto';
import { ChatError } from './errors.mjs';

const system = {
  role: 'system',
  content: 'You are the support assistant for a fictional Workspace app. Project export uses Settings → Export project → CSV. An empty project exports column headers only. State when you lack an answer.',
};

export function createChat(complete) {
  return {
    open() {
      return { conversationId: randomUUID() };
    },
    async send({ text } = {}) {
      if (typeof text !== 'string' || !text.trim() || text.length > 1500) {
        throw new ChatError(400, 'Enter a message of 1 to 1500 characters.');
      }
      const reply = await complete([system, { role: 'user', content: text.trim() }], { attempt: 1 });
      return { reply };
    },
  };
}
