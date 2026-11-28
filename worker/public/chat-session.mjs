import { products, productBySku } from './store/catalog.mjs';
import { shopPages } from './store/shop-pages.mjs';

export const chatSessionKey = 'lantern-cove-chat-v1';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const paths = new Set([...products, ...shopPages].map(entry => entry.path));
const statuses = new Set(['answered', 'refused', 'clarify', 'fallback', 'casual', 'cart_confirmation']);

export function newChatSession(phase = 'ready') {
  return { version: 1, phase, conversation: null, pending: null, turns: [] };
}

export function openedConversation(response, now = Date.now()) {
  const { serverTime, expiresAt } = response ?? {};
  if (!Number.isSafeInteger(serverTime) || serverTime <= 0 || !(expiresAt > serverTime)) return null;
  return savedConversation({ ...response, localExpiresAt: now + (expiresAt - serverTime) });
}

function savedConversation(value) {
  const { conversationId, expiresAt, localExpiresAt } = value ?? {};
  if (typeof conversationId !== 'string' || !uuid.test(conversationId)
      || !Number.isSafeInteger(expiresAt) || expiresAt <= 0
      || !Number.isSafeInteger(localExpiresAt) || localExpiresAt <= 0) return null;
  return { conversationId, expiresAt, localExpiresAt };
}

function message(value) {
  if (typeof value?.turnId !== 'string' || !uuid.test(value.turnId)
      || typeof value.text !== 'string' || !value.text.trim() || value.text.length > 1000) return null;
  return { turnId: value.turnId, text: value.text };
}

function citation(value) {
  if (typeof value?.title !== 'string' || !value.title || value.title.length > 200) return null;
  if (value.url === undefined) return { title: value.title };
  if (typeof value.url === 'string' && (paths.has(value.url) || /^\/catalog\/[a-z0-9-]+\.md$/.test(value.url))) {
    return { title: value.title, url: value.url };
  }
  return null;
}

function cartOffer(value) {
  const product = productBySku.get(value?.sku);
  if (!product || !Number.isInteger(value.quantity) || value.quantity < 1 || value.quantity > product.stock) return null;
  return { sku: value.sku, quantity: value.quantity };
}

// Copy only the display fields used by the chat. Cached data never supplies HTML.
export function displayReply(value) {
  if (typeof value?.reply !== 'string' || value.reply.length > 1500) return null;
  const sources = Array.isArray(value.sources) ? value.sources.slice(0, 4).map(citation).filter(Boolean) : [];
  const cartActions = Array.isArray(value.cartActions) ? value.cartActions.slice(0, 2).map(cartOffer).filter(Boolean) : [];
  return { reply: value.reply, status: statuses.has(value.status) ? value.status : undefined, sources, cartActions };
}

export function restoreChatSession(raw, now = Date.now()) {
  if (typeof raw !== 'string' || raw.length > 600_000) return newChatSession();
  let value;
  try { value = JSON.parse(raw); } catch { return newChatSession(); }
  if (value?.version !== 1) return newChatSession();
  const pending = message(value.pending);
  if (value.phase === 'opening' || value.phase === 'restart') {
    return { ...newChatSession('restart'), pending };
  }
  if (value.phase === 'expired') return newChatSession('expired');
  if (value.phase !== 'ready') return newChatSession();
  const conversation = savedConversation(value.conversation);
  if (conversation && conversation.localExpiresAt <= now) return newChatSession('expired');

  const turns = [];
  const seen = new Set();
  if (conversation && Array.isArray(value.turns)) {
    for (const entry of value.turns.slice(-30)) {
      const turn = message(entry);
      const result = displayReply(entry?.result);
      if (!turn || !result || seen.has(turn.turnId)) continue;
      turns.push({ ...turn, result });
      seen.add(turn.turnId);
    }
  }
  return { ...newChatSession(), conversation, turns, pending: seen.has(pending?.turnId) ? null : pending };
}
