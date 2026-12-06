import { priceText, productBySku } from './store/catalog.mjs';

const key = 'lantern-cove-cart-v1';
const notice = document.getElementById('shop-notice');
let noticeTimer;

function readCart() {
  try {
    const stored = JSON.parse(localStorage.getItem(key) || '{}');
    return new Map([...productBySku].flatMap(([sku, product]) => {
      const qty = stored?.[sku];
      return Number.isInteger(qty) && qty > 0 && product.stock > 0
        ? [[sku, Math.min(qty, product.stock)]] : [];
    }));
  } catch {
    return new Map();
  }
}

function showNotice(text) {
  if (!notice) return;
  clearTimeout(noticeTimer);
  notice.textContent = text;
  notice.hidden = false;
  noticeTimer = setTimeout(() => { notice.hidden = true; }, 3800);
}

async function editCart(change) {
  try {
    const edit = () => {
      const cart = readCart();
      if (change(cart) === false) return false;
      localStorage.setItem(key, JSON.stringify(Object.fromEntries(cart)));
      return true;
    };
    // Use the same lock for every write to the existing cross-tab cart.
    return navigator.locks ? await navigator.locks.request(key, edit) : await editWithDatabaseLock(edit);
  } catch {
    showNotice('This browser could not save the cart.');
    return false;
  }
}

async function editWithDatabaseLock(edit) {
  // Older browsers and plain HTTP can serialize cart writes through an
  // IndexedDB read/write transaction without changing the stored cart format.
  const database = await new Promise((resolve, reject) => {
    const open = indexedDB.open(key, 1);
    open.onupgradeneeded = () => { open.result.createObjectStore('writes'); };
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction('writes', 'readwrite');
      const gate = transaction.objectStore('writes').get(key);
      transaction.onabort = () => reject(transaction.error);
      gate.onsuccess = () => {
        try { resolve(edit()); } catch (error) { reject(error); }
      };
    });
  } finally {
    database.close();
  }
}

export async function addToCart(sku, quantity = 1) {
  const product = productBySku.get(sku);
  if (!product || !Number.isInteger(quantity) || quantity < 1 || quantity > product.stock) return false;
  const saved = await editCart(cart => {
    const next = (cart.get(sku) ?? 0) + quantity;
    if (next > product.stock) {
      showNotice('Your cart already has the maximum available quantity.');
      return false;
    }
    cart.set(sku, next);
  });
  if (!saved) return false;
  renderCart();
  showNotice(product.name + ' added to your cart.');
  return true;
}

function renderCart(focusSku) {
  const cart = readCart();
  const count = [...cart.values()].reduce((total, qty) => total + qty, 0);
  document.querySelectorAll('[data-cart-count]').forEach(node => { node.textContent = String(count); });
  const items = document.getElementById('cart-items');
  if (!items) return;
  items.replaceChildren();
  if (!cart.size) items.append(Object.assign(document.createElement('p'), { textContent: 'Your cart is empty.' }));
  let total = 0;
  for (const [sku, quantity] of cart) {
    const product = productBySku.get(sku);
    total += product.price * quantity;
    const line = document.createElement('article');
    line.className = 'cart-row';
    const details = document.createElement('div');
    const link = Object.assign(document.createElement('a'), { href: product.path, textContent: product.name });
    const unit = Object.assign(document.createElement('p'), { textContent: priceText(product.price) + ' each' });
    details.append(link, unit);
    const label = Object.assign(document.createElement('label'), { className: 'cart-quantity', textContent: 'Quantity' });
    const input = Object.assign(document.createElement('input'), { type: 'number', value: String(quantity), min: '1', max: String(product.stock) });
    input.dataset.cartSku = sku;
    input.addEventListener('change', async () => {
      const next = input.valueAsNumber;
      if (!Number.isInteger(next) || next < 1 || next > product.stock) {
        input.value = String(quantity);
        return;
      }
      await editCart(cart => {
        if (!cart.has(sku)) return false;
        cart.set(sku, next);
      });
      renderCart(sku);
    });
    label.append(input);
    const remove = Object.assign(document.createElement('button'), { type: 'button', className: 'text-button', textContent: 'Remove' });
    remove.setAttribute('aria-label', 'Remove ' + product.name);
    remove.addEventListener('click', async () => {
      if (await editCart(cart => { cart.delete(sku); })) {
        renderCart();
        items.querySelector('a')?.focus();
      }
    });
    line.append(details, label, remove);
    items.append(line);
    if (focusSku === sku) input.focus();
  }
  document.getElementById('cart-total').textContent = priceText(total);
}

document.querySelectorAll('[data-add-sku]').forEach(button => button.addEventListener('click', () => {
  const quantity = button.closest('.purchase')?.querySelector('[data-quantity]');
  if (quantity && !quantity.reportValidity()) return;
  addToCart(button.dataset.addSku, quantity ? quantity.valueAsNumber : 1);
}));

const filters = [...document.querySelectorAll('[data-filter]')];
for (const button of filters) button.addEventListener('click', () => {
  const category = button.dataset.filter;
  for (const filter of filters) filter.setAttribute('aria-pressed', String(filter === button));
  let count = 0;
  document.querySelectorAll('[data-category]').forEach(card => {
    card.hidden = category !== 'all' && card.dataset.category !== category;
    if (!card.hidden) count++;
  });
  document.getElementById('product-count').textContent = count + (count === 1 ? ' product' : ' products');
});

const guide = document.getElementById('guide');
for (const button of document.querySelectorAll('[data-guide]')) button.addEventListener('click', () => {
  if (!guide.open) guide.showModal();
  const message = document.getElementById('message');
  if (button.dataset.guidePrompt && !message.readOnly && !message.value) {
    message.value = button.dataset.guidePrompt;
  }
  message.focus();
});
document.querySelector('[data-guide-close]').addEventListener('click', () => guide.close());
window.addEventListener('storage', event => { if (event.key === key || event.key === null) renderCart(); });
renderCart();
