const messages = document.querySelector('#messages');
const starter = document.querySelector('#starter');
const form = document.querySelector('#composer');
const input = document.querySelector('#message');
const send = document.querySelector('#send');
const feedback = document.querySelector('#feedback');
const errorText = document.querySelector('#chat-error');
const newChat = document.querySelector('#new-chat');
const example = document.querySelector('#example');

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
}

async function sendMessage(text) {
  if (!text || send.disabled) return;
  append('user', text);
  send.disabled = newChat.disabled = true;
  feedback.hidden = true;
  try {
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    append('assistant', result.reply);
  } catch (error) {
    errorText.textContent = error.message;
    feedback.hidden = false;
  } finally {
    send.disabled = newChat.disabled = false;
  }
}

form.addEventListener('submit', event => {
  event.preventDefault();
  const text = input.value.trim();
  if (!text || send.disabled) return;
  input.value = '';
  void sendMessage(text);
});
example.addEventListener('click', () => { void sendMessage(example.textContent); });
newChat.addEventListener('click', () => {
  messages.replaceChildren();
  starter.hidden = false;
  feedback.hidden = true;
  input.value = '';
  input.focus();
});
fetch('/api/info').then(response => response.json()).then(({ provider }) => {
  document.querySelector('#provider').textContent = provider === 'mock' ? 'Mock provider' : provider;
}).catch(() => {});
