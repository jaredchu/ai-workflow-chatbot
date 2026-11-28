import { addToCart } from './shop.mjs';
import { productBySku } from './store/catalog.mjs';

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
const knowledgeLabels = { fixture: 'Bundled catalog', 'ai-search': 'AI Search' };
const statusNotes = { refused: 'Outside this assistant’s scope', clarify: 'Needs more detail', fallback: 'Not covered by the catalog' };

let conversationId = null;
let failedTurn = null;
let busy = false;
let siteKey;
let challengeScript;
let challengeWidget;
let challengeToken;

class RequestError extends Error {
  constructor(message, retryable, code) {
    super(message);
    this.retryable = retryable;
    this.code = code;
  }
}

function append(role, content, { status, sources = [], cartActions = [] } = {}) {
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
  // Off-site Markdown cites its approved title. Only app-owned paths become links.
  const citations = sources.filter(source => typeof source?.title === 'string'
    && (source.url === undefined || (typeof source.url === 'string' && /^\/(?!\/)/.test(source.url))));
  if (citations.length) {
    const list = document.createElement('ul');
    list.className = 'sources';
    list.setAttribute('aria-label', 'Sources');
    for (const source of citations) {
      const entry = document.createElement('li');
      if (source.url) {
        const link = document.createElement('a');
        link.href = source.url;
        link.target = '_blank';
        link.rel = 'noopener';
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
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'button assistant-add';
    button.textContent = 'Add ' + quantity + ' × ' + product.name;
    button.addEventListener('click', () => {
      if (!addToCart(sku, quantity)) return;
      button.textContent = 'Added to cart';
      button.disabled = true;
    });
    item.append(button);
  }
  messages.append(item);
  item.scrollIntoView({ block: 'nearest' });
  return item;
}

function setBusy(value) {
  busy = value;
  // The composer cannot send while busy or while a failed turn awaits retry, so lock the draft too.
  const locked = value || failedTurn !== null;
  send.disabled = input.readOnly = locked;
  for (const button of examples.querySelectorAll('button')) button.disabled = locked;
  newChat.disabled = retry.disabled = value;
}

function showError(message, canRetry) {
  errorText.textContent = message;
  retry.hidden = !canRetry;
  feedback.hidden = false;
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
    throw new RequestError(result.error || 'The chat could not process this message.', result.retryable ?? response.status >= 500, result.code);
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
  if (challengeWidget === undefined) return;
  challengeToken = undefined;
  verification.hidden = false;
  window.turnstile.reset(challengeWidget);
}

async function openConversation() {
  await infoReady;
  if (!siteKey) return postJson('/api/conversations', {});
  try {
    await renderChallenge();
  } catch {
    throw new RequestError('The verification check could not load. Try again.', false);
  }
  if (!challengeToken) throw new RequestError('Complete the verification above, then send your message.', false);
  try {
    const opened = await postJson('/api/conversations', { turnstileToken: challengeToken });
    challengeToken = undefined;
    verification.hidden = true;
    return opened;
  } catch (error) {
    resetChallenge();
    throw error;
  }
}

async function attempt(turn) {
  const retrying = failedTurn === turn;
  setBusy(true);
  feedback.hidden = true;
  try {
    if (!conversationId) {
      const opened = await openConversation();
      if (typeof opened.conversationId !== 'string') throw new RequestError('The chat could not start. Retry this message.', true);
      conversationId = opened.conversationId;
    }
    const result = await postJson('/api/chat', { conversationId, turnId: turn.turnId, text: turn.text });
    if (typeof result.reply !== 'string') throw new RequestError('The reply was incomplete. Retry this message.', true);
    failedTurn = null;
    append('assistant', result.reply, {
      status: result.status,
      sources: Array.isArray(result.sources) ? result.sources : [],
      cartActions: Array.isArray(result.cartActions) ? result.cartActions : [],
    });
    if (retrying) input.focus();
  } catch (error) {
    if (error.code === 'conversation_not_found') {
      conversationId = null;
      resetChallenge();
    }
    if (error.retryable) {
      failedTurn = turn;
      showError(error.message, true);
    } else {
      // The server dropped this turn, so remove its bubble and return the text for editing,
      // unless the composer already holds a separate draft.
      failedTurn = null;
      turn.item.remove();
      if (!messages.children.length) starter.hidden = false;
      if (!input.value.trim()) input.value = turn.text;
      showError(error.message, false);
    }
  } finally {
    setBusy(false);
    if (failedTurn) retry.focus();
  }
}

function sendMessage(text) {
  if (!text || busy || failedTurn) return;
  void attempt({ turnId: crypto.randomUUID(), text, item: append('user', text) });
}

form.addEventListener('submit', event => {
  event.preventDefault();
  const text = input.value.trim();
  if (!text || busy || failedTurn) return;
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
  if (failedTurn && !busy) void attempt(failedTurn);
});
newChat.addEventListener('click', () => {
  if (busy) return;
  conversationId = null;
  resetChallenge();
  if (siteKey) verification.hidden = false;
  failedTurn = null;
  messages.replaceChildren();
  starter.hidden = false;
  feedback.hidden = true;
  retry.hidden = true;
  input.value = '';
  setBusy(false);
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
  if (guide.open && !conversationId) void infoReady.then(renderChallenge).catch(() => {});
}).observe(guide, { attributes: true, attributeFilter: ['open'] });
