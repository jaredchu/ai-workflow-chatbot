import { addToCart } from './shop.mjs';
import { productBySku } from './store/catalog.mjs';
import { chatSessionKey, displayReply, newChatSession, openedConversation, restoreChatSession } from './chat-session.mjs';

const messages = document.querySelector('#messages');
const starter = document.querySelector('#starter');
const examples = document.querySelector('#examples');
const form = document.querySelector('#composer');
const input = document.querySelector('#message');
const send = document.querySelector('#send');
const feedback = document.querySelector('#feedback');
const errorText = document.querySelector('#chat-error');
const retry = document.querySelector('#retry');
const newChat = document.querySelector('#new-chat');
const access = document.querySelector('#access');
const accessCode = document.querySelector('#access-code');
const verification = document.querySelector('#turnstile');
const guide = document.querySelector('#guide');

const providerLabels = { mock: 'Mock replies', openai: 'OpenAI', deepseek: 'DeepSeek' };
const knowledgeLabels = {
  fixture: 'Bundled catalog',
  'ai-search': 'AI Search',
  'markdown-prefix': 'Bundled Markdown + AI Search',
};
const statusNotes = { refused: 'Outside this assistant’s scope', clarify: 'Needs more detail', fallback: 'Not covered by the catalog' };

let chat = newChatSession();
let pendingItem = null;
let activeRequest = null;
let busy = false;
let siteKey;
let challengeScript;
let challengeWidget;
let challengeToken;

class RequestError extends Error {
  constructor(message, retryable, code, status) {
    super(message);
    this.retryable = retryable;
    this.code = code;
    this.status = status;
  }
}

function append(role, content, { status, sources = [], cartActions = [] } = {}, readOnlyOffers = false) {
  starter.hidden = true;
  const item = document.createElement('li');
  item.className = 'message';
  item.dataset.role = role;
  if (status) item.dataset.status = status;
  const label = document.createElement('strong');
  label.textContent = role === 'user' ? 'You' : 'Assistant';
  const text = document.createElement('p');
  text.textContent = content;
  item.append(label, text);
  if (statusNotes[status]) {
    const note = document.createElement('small');
    note.textContent = statusNotes[status];
    item.append(note);
  }
  // Display snapshots have already checked which citations can become links.
  if (sources.length) {
    const list = document.createElement('ul');
    list.className = 'sources';
    list.setAttribute('aria-label', 'Sources');
    for (const source of sources) {
      const entry = document.createElement('li');
      if (source.url) {
        const link = document.createElement('a');
        link.href = source.url;
        link.textContent = source.title;
        entry.append(link);
      } else {
        entry.textContent = source.title;
      }
      list.append(entry);
    }
    item.append(list);
  }
  for (const { sku, quantity } of cartActions) {
    const product = productBySku.get(sku);
    if (!product || !Number.isInteger(quantity) || quantity < 1 || quantity > product.stock) continue;
    if (readOnlyOffers) {
      const offer = document.createElement('small');
      offer.textContent = 'Previous offer for ' + quantity + ' × ' + product.name + '. Ask again to add it.';
      item.append(offer);
      continue;
    }
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'button assistant-add';
    button.textContent = 'Add ' + quantity + ' × ' + product.name;
    button.addEventListener('click', async () => {
      button.disabled = true;
      if (await addToCart(sku, quantity)) button.textContent = 'Added to cart';
      else button.disabled = false;
    });
    item.append(button);
  }
  messages.append(item);
  item.scrollIntoView({ block: 'nearest' });
  return item;
}

function setBusy(value) {
  busy = value;
  const locked = value || chat.pending !== null || chat.phase !== 'ready';
  send.disabled = input.readOnly = locked;
  for (const button of examples.querySelectorAll('button')) button.disabled = locked;
  newChat.disabled = retry.disabled = value;
}

function showError(message, canRetry) {
  errorText.textContent = message;
  retry.hidden = !canRetry;
  feedback.hidden = false;
}

function remember(next) {
  chat = next;
  try {
    window.sessionStorage.setItem(chatSessionKey, JSON.stringify(next));
  } catch {
    // Keep the current page usable if the browser denies storage.
  }
}

function renderSession() {
  messages.replaceChildren();
  starter.hidden = false;
  feedback.hidden = retry.hidden = true;
  pendingItem = null;
  newChat.textContent = chat.phase === 'restart' ? 'Restart chat' : 'New chat';
  for (const { text, result } of chat.turns) {
    append('user', text);
    append('assistant', result.reply, result, true);
  }
  if (chat.phase === 'expired') {
    showError('This chat expired. Choose New chat to start again.', false);
  } else if (chat.phase === 'restart') {
    showError('The first chat opening could not be confirmed. Choose Restart chat to try again.', false);
  } else if (chat.pending) {
    pendingItem = append('user', chat.pending.text);
    showError('This message is waiting for a reply. Choose Retry to continue.', true);
  }
  setBusy(busy);
}

function restoreSession() {
  let raw;
  try {
    raw = window.sessionStorage.getItem(chatSessionKey);
  } catch {
    raw = JSON.stringify(chat);
  }
  remember(restoreChatSession(raw));
  renderSession();
}

function expireChat() {
  remember(newChatSession('expired'));
  resetChallenge();
  input.value = '';
  renderSession();
}

function checkExpiry() {
  if (chat.conversation && chat.conversation.localExpiresAt <= Date.now()) {
    expireChat();
    return true;
  }
  return false;
}

async function postJson(path, body) {
  const headers = { 'Content-Type': 'application/json' };
  if (!access.hidden && accessCode.value) headers['X-Access-Code'] = accessCode.value;
  let response;
  try {
    response = await fetch(path, { method: 'POST', headers, body: JSON.stringify(body) });
  } catch {
    throw new RequestError('The connection was lost. Retry this message.', true);
  }
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new RequestError(result?.error || 'The chat could not process this message.',
      result?.retryable ?? response.status >= 500, result?.code, response.status);
  }
  return result;
}

function renderChallenge() {
  if (!siteKey || challengeWidget !== undefined) return Promise.resolve();
  verification.hidden = false;
  challengeScript ??= new Promise((resolve, reject) => {
    if (typeof window.turnstile?.render === 'function') return resolve();
    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.addEventListener('load', () => {
      if (typeof window.turnstile?.render === 'function') resolve();
      else reject(new Error('The Turnstile API did not initialize.'));
    }, { once: true });
    script.addEventListener('error', reject, { once: true });
    document.head.append(script);
  }).catch(error => { challengeScript = undefined; throw error; });
  return challengeScript.then(() => {
    if (challengeWidget !== undefined) return;
    challengeWidget = window.turnstile.render(verification, {
      sitekey: siteKey,
      action: 'shop-chat',
      callback: token => { challengeToken = token; },
      'expired-callback': () => { challengeToken = undefined; },
      'error-callback': () => { challengeToken = undefined; },
    });
  });
}

function resetChallenge() {
  challengeToken = undefined;
  if (challengeWidget === undefined) {
    if (guide.open) void infoReady.then(renderChallenge).catch(() => {});
    return;
  }
  verification.hidden = false;
  window.turnstile.reset(challengeWidget);
}

async function openConversation(request) {
  await infoReady;
  if (activeRequest !== request) return;
  if (!siteKey) return postJson('/api/conversations', {});
  try {
    await renderChallenge();
  } catch {
    throw new RequestError('The verification check could not load. Try again.', false, 'challenge_unavailable');
  }
  if (activeRequest !== request) return;
  if (!challengeToken) throw new RequestError('Complete the verification above, then send your message.', false, 'challenge_required');
  try {
    const opened = await postJson('/api/conversations', { turnstileToken: challengeToken });
    if (activeRequest !== request) return;
    challengeToken = undefined;
    verification.hidden = true;
    return opened;
  } catch (error) {
    if (activeRequest === request) resetChallenge();
    throw error;
  }
}

async function attempt(turn, retrying = false) {
  if (checkExpiry()) return;
  const request = {};
  activeRequest = request;
  remember({ ...chat, phase: chat.conversation ? 'ready' : 'opening', pending: turn });
  setBusy(true);
  feedback.hidden = true;
  let needsCode = false;
  try {
    if (!chat.conversation) {
      const opened = await openConversation(request);
      if (activeRequest !== request) return;
      const conversation = openedConversation(opened);
      if (!conversation) throw new RequestError('The first chat response was incomplete.', false);
      remember({ ...chat, phase: 'ready', conversation });
    }
    const result = await postJson('/api/chat', { conversationId: chat.conversation.conversationId, turnId: turn.turnId, text: turn.text });
    if (activeRequest !== request) return;
    const display = displayReply(result);
    if (!display || result.turnId !== turn.turnId) throw new RequestError('The reply was incomplete. Retry this message.', true);
    remember({ ...chat, pending: null, turns: [...chat.turns, { ...turn, result: display }] });
    append('assistant', display.reply, display, result.replayed === true);
    pendingItem = null;
    if (retrying) input.focus();
  } catch (error) {
    if (activeRequest !== request) return;
    if (error.code === 'conversation_not_found') {
      expireChat();
    } else if (chat.phase === 'opening' && !['challenge_required', 'challenge_unavailable'].includes(error.code)
        && (!error.status || error.status >= 500)) {
      remember({ ...chat, phase: 'restart' });
      renderSession();
    } else if (chat.conversation && error.code === 'access_required') {
      needsCode = true;
      showError('Enter the access code, then choose Retry for this message.', true);
    } else if (error.retryable) {
      remember({ ...chat, phase: 'ready' });
      showError(error.message, true);
    } else {
      // The server dropped this turn, so remove its bubble and return the text for editing,
      // unless the composer already holds a separate draft.
      remember({ ...chat, phase: 'ready', pending: null });
      pendingItem?.remove();
      pendingItem = null;
      if (!messages.children.length) starter.hidden = false;
      if (!input.value.trim()) input.value = turn.text;
      showError(error.message, false);
    }
  } finally {
    if (activeRequest === request) {
      activeRequest = null;
      setBusy(false);
      if (needsCode && !access.hidden) accessCode.focus();
      else if (!retry.hidden && chat.pending) retry.focus();
    }
  }
}

function sendMessage(text) {
  if (!text || busy || chat.pending || chat.phase !== 'ready' || checkExpiry()) return;
  pendingItem = append('user', text);
  void attempt({ turnId: crypto.randomUUID(), text });
}

form.addEventListener('submit', event => {
  event.preventDefault();
  const text = input.value.trim();
  if (!text || busy || chat.pending || chat.phase !== 'ready') return;
  input.value = '';
  sendMessage(text);
});
input.enterKeyHint = 'send';
input.addEventListener('keydown', event => {
  if (event.key !== 'Enter' || event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return;
  // Enter that confirms an IME candidate must not send. Safari ends composition before this
  // keydown, so isComposing is false there and only keyCode 229 identifies it.
  if (event.isComposing || event.keyCode === 229) return;
  event.preventDefault();
  if (send.disabled) return;
  // Go through the form so the Send button's validation and submit handler stay the only path.
  if (typeof form.requestSubmit === 'function') form.requestSubmit(send);
  else send.click();
});
retry.addEventListener('click', () => {
  if (chat.pending && chat.phase === 'ready' && !busy) void attempt(chat.pending, true);
});
newChat.addEventListener('click', () => {
  if (busy) return;
  const draft = chat.phase === 'restart' ? chat.pending?.text ?? '' : '';
  remember(newChatSession());
  resetChallenge();
  renderSession();
  input.value = draft;
  input.focus();
});

const infoReady = fetch('/api/info').then(response => response.json()).then(info => {
  document.querySelector('#provider').textContent = `Provider: ${providerLabels[info.provider] ?? info.provider}`;
  document.querySelector('#knowledge').textContent = `Knowledge: ${knowledgeLabels[info.knowledge] ?? info.knowledge}`;
  if (Number.isInteger(info.maxTextChars)) input.maxLength = info.maxTextChars;
  access.hidden = !info.accessRequired;
  siteKey = typeof info.turnstileSiteKey === 'string' ? info.turnstileSiteKey : undefined;
  for (const prompt of (info.samplePrompts ?? []).slice(0, 2)) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'secondary';
    button.textContent = prompt;
    button.addEventListener('click', () => sendMessage(prompt));
    examples.append(button);
  }
  if (!info.ready && Array.isArray(info.issues)) {
    const list = document.querySelector('#setup-issues');
    for (const issue of info.issues) {
      const item = document.createElement('li');
      item.textContent = issue;
      list.append(item);
    }
    document.querySelector('#setup').hidden = false;
  }
  setBusy(busy);
}).catch(() => {});

new MutationObserver(() => {
  if (!guide.open || busy || checkExpiry()) return;
  if (chat.phase === 'ready' && !chat.conversation) void infoReady.then(renderChallenge).catch(() => {});
}).observe(guide, { attributes: true, attributeFilter: ['open'] });

// Leave the pending snapshot intact if navigation interrupts a request. A
// document revived by Back reads the tab's current snapshot before drawing.
window.addEventListener('pagehide', () => { activeRequest = null; });
window.addEventListener('pageshow', event => {
  if (!event.persisted) return;
  busy = false;
  input.value = '';
  restoreSession();
});
restoreSession();
