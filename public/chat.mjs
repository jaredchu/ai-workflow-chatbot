const messages = document.querySelector('#messages');
const starter = document.querySelector('#starter');
const form = document.querySelector('#composer');
const input = document.querySelector('#message');
const send = document.querySelector('#send');
const feedback = document.querySelector('#feedback');
const errorText = document.querySelector('#chat-error');
const retry = document.querySelector('#retry');
const newChat = document.querySelector('#new-chat');
const example = document.querySelector('#example');

let conversationId = null;
let failedTurn = null;
let busy = false;

class RequestError extends Error {
  constructor(message, retryable) {
    super(message);
    this.retryable = retryable;
  }
}

function append(role, content) {
  starter.hidden = true;
  const item = document.createElement('li');
  item.className = 'message';
  item.dataset.role = role;
  const label = document.createElement('strong');
  label.textContent = role === 'user' ? 'You' : 'Support';
  const text = document.createElement('p');
  text.textContent = content;
  item.append(label, text);
  messages.append(item);
  return item;
}

function setBusy(value) {
  busy = value;
  // The composer cannot send while busy or while a failed turn awaits retry, so lock the draft too.
  send.disabled = example.disabled = input.readOnly = value || failedTurn !== null;
  newChat.disabled = retry.disabled = value;
}

function showError(message, canRetry) {
  errorText.textContent = message;
  retry.hidden = !canRetry;
  feedback.hidden = false;
}

async function postJson(path, body) {
  let response;
  try {
    response = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new RequestError('The connection was lost. Retry this message.', true);
  }
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new RequestError(result.error || 'The chat could not process this message.', result.retryable ?? response.status >= 500);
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
    append('assistant', result.reply);
    if (retrying) input.focus();
  } catch (error) {
    if (error.retryable) {
      failedTurn = turn;
      showError(error.message, true);
    } else {
      // The server dropped this turn, so remove its bubble and return the text for editing,
      // unless the composer already holds a separate draft (e.g. the example was sent over it).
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
example.addEventListener('click', () => { sendMessage(example.textContent.trim()); });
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
fetch('/api/info').then(response => response.json()).then(({ provider }) => {
  document.querySelector('#provider').textContent = provider === 'mock' ? 'Mock provider' : provider;
}).catch(() => {});
