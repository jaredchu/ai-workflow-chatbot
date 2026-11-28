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

const providerLabels = { mock: 'Mock replies', openai: 'OpenAI', deepseek: 'DeepSeek' };
const knowledgeLabels = { fixture: 'Bundled catalog', 'ai-search': 'AI Search' };
const statusNotes = { refused: 'Outside this assistant’s scope', clarify: 'Needs more detail', fallback: 'Not covered by the catalog' };

let conversationId = null;
let failedTurn = null;
let busy = false;

class RequestError extends Error {
  constructor(message, retryable, code) {
    super(message);
    this.retryable = retryable;
    this.code = code;
  }
}

function append(role, content, { status, sources = [] } = {}) {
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
  // Only server-mapped, same-origin catalog paths become links.
  const links = sources.filter(source => typeof source?.url === 'string' && /^\/(?!\/)/.test(source.url) && typeof source.title === 'string');
  if (links.length) {
    const list = document.createElement('ul');
    list.className = 'sources';
    list.setAttribute('aria-label', 'Sources');
    for (const source of links) {
      const entry = document.createElement('li');
      const link = document.createElement('a');
      link.href = source.url;
      link.target = '_blank';
      link.rel = 'noopener';
      link.textContent = source.title;
      entry.append(link);
      list.append(entry);
    }
    item.append(list);
  }
  messages.append(item);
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

async function attempt(turn) {
  const retrying = failedTurn === turn;
  setBusy(true);
  feedback.hidden = true;
  try {
    if (!conversationId) {
      const opened = await postJson('/api/conversations', {});
      if (typeof opened.conversationId !== 'string') throw new RequestError('The chat could not start. Retry this message.', true);
      conversationId = opened.conversationId;
    }
    const result = await postJson('/api/chat', { conversationId, turnId: turn.turnId, text: turn.text });
    if (typeof result.reply !== 'string') throw new RequestError('The reply was incomplete. Retry this message.', true);
    failedTurn = null;
    append('assistant', result.reply, { status: result.status, sources: Array.isArray(result.sources) ? result.sources : [] });
    if (retrying) input.focus();
  } catch (error) {
    if (error.code === 'conversation_not_found') conversationId = null;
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
retry.addEventListener('click', () => {
  if (failedTurn && !busy) void attempt(failedTurn);
});
newChat.addEventListener('click', () => {
  if (busy) return;
  conversationId = null;
  failedTurn = null;
  messages.replaceChildren();
  starter.hidden = false;
  feedback.hidden = true;
  retry.hidden = true;
  input.value = '';
  setBusy(false);
  input.focus();
});

fetch('/api/info').then(response => response.json()).then(info => {
  document.querySelector('#provider').textContent = `Provider: ${providerLabels[info.provider] ?? info.provider}`;
  document.querySelector('#knowledge').textContent = `Knowledge: ${knowledgeLabels[info.knowledge] ?? info.knowledge}`;
  if (info.assistant?.name) {
    document.querySelector('#title').textContent = info.assistant.name;
    document.title = info.assistant.name;
  }
  if (info.assistant?.tagline) document.querySelector('#tagline').textContent = info.assistant.tagline;
  if (Number.isInteger(info.maxTextChars)) input.maxLength = info.maxTextChars;
  access.hidden = !info.accessRequired;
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
