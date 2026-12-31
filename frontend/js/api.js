// ============================================
// Pallvi's Crochet — API Client (v5 — Role-scoped)
// Uses getToken() from auth.js for correct session
// ============================================

const API_URL = 'http://localhost:5000/api';

// ---------- TOKEN RESOLVER ----------
function resolveToken() {
  // Prefer getToken() from auth.js (role-scoped)
  if (typeof getToken === 'function') {
    const t = getToken();
    if (t) return t;
  }
  // Fallbacks
  if (typeof isAdminContext === 'function' && isAdminContext()) {
    return localStorage.getItem('admin_token') || localStorage.getItem('token');
  }
  return localStorage.getItem('customer_token') || localStorage.getItem('token');
}

// ---------- CORE FETCH WRAPPER ----------
async function api(path, options = {}) {
  const token = resolveToken();

  const res = await fetch(API_URL + path, {
    ...options,
    headers: {
      ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
      ...options.headers,
    },
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    const err = new Error(data.message || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }

  return data;
}

// ---------- CART ITEM NORMALIZER ----------
function normalizeCartItem(raw) {
  if (!raw || typeof raw !== 'object') return null;

  const p = (raw.productId && typeof raw.productId === 'object')
    ? raw.productId
    : (raw.product && typeof raw.product === 'object' ? raw.product : raw);

  const productId = Number(
    p.id ?? p._id ?? raw.productId ?? raw.product_id ?? raw.id ?? 0
  );
  const quantity = Number(raw.quantity ?? 1);
  const price = Number(p.price ?? raw.price ?? 0);

  if (!Number.isFinite(productId) || productId <= 0) return null;
  if (!Number.isFinite(quantity) || quantity <= 0) return null;

  return {
    productId,
    name: p.name ?? raw.name ?? 'Product',
    price: Number.isFinite(price) ? price : 0,
    icon: p.icon ?? raw.icon ?? 'fa-crochet',
    image_url: p.image_url ?? raw.image_url ?? '',
    quantity,
  };
}

// ---------- CART HELPERS (API-backed, safe) ----------
async function getCart() {
  try {
    const cart = await api('/cart');

    let rawItems = [];
    if (Array.isArray(cart)) rawItems = cart;
    else if (cart && Array.isArray(cart.items)) rawItems = cart.items;
    else if (cart && cart.data && Array.isArray(cart.data.items)) rawItems = cart.data.items;

    return rawItems.map(normalizeCartItem).filter(Boolean);
  } catch (err) {
    console.warn('getCart failed:', err.message);
    return [];
  }
}

async function addToCart(productId, qty = 1) {
  try {
    const id = Number(productId);
    if (!Number.isInteger(id) || id <= 0) {
      throw new Error('Invalid product ID');
    }

    await api('/cart', {
      method: 'POST',
      body: JSON.stringify({
        productId: id,
        quantity: Math.max(1, Number(qty) || 1),
      }),
    });

    await refreshCartCount();
    return true;
  } catch (err) {
    const msg = (err.message || '').toLowerCase();
    if (err.status === 401 || msg.includes('token') || msg.includes('authorization')) {
      alert('Please login to add items to your cart.');
      location.href = 'login.html';
    } else {
      alert(err.message || 'Could not add to cart');
    }
    return false;
  }
}

async function removeFromCart(productId) {
  try {
    const id = Number(productId);
    if (!Number.isInteger(id) || id <= 0) return;

    await api('/cart/' + id, { method: 'DELETE' });
    await refreshCartCount();
  } catch (err) {
    alert(err.message || 'Could not remove item');
  }
}

async function updateCartQty(productId, newQty) {
  try {
    const id = Number(productId);
    if (!Number.isInteger(id) || id <= 0) return;

    const qty = Number(newQty);
    if (!Number.isFinite(qty)) return;

    await api('/cart/' + id, {
      method: 'PUT',
      body: JSON.stringify({ quantity: qty }),
    });

    await refreshCartCount();
  } catch (err) {
    alert(err.message || 'Could not update quantity');
  }
}

async function refreshCartCount() {
  const el = document.getElementById('navCartCount');
  try {
    const cart = await api('/cart');
    let rawItems = [];
    if (Array.isArray(cart)) rawItems = cart;
    else if (cart && Array.isArray(cart.items)) rawItems = cart.items;

    const count = rawItems.reduce((s, i) => s + (Number(i.quantity) || 0), 0);
    if (el) el.textContent = count;
  } catch {
    if (el) el.textContent = 0;
  }
}

// ---------- WISHLIST (localStorage, per-user) ----------
function wishlistKey() {
  const u = typeof getCurrentUser === 'function' ? getCurrentUser() : null;
  return u ? 'wishlist_' + u.email : 'wishlist_guest';
}

function getWishlist() {
  try {
    const raw = localStorage.getItem(wishlistKey());
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.map(String) : [];
  } catch {
    return [];
  }
}

function saveWishlist(w) {
  localStorage.setItem(wishlistKey(), JSON.stringify(Array.isArray(w) ? w.map(String) : []));
}

function isInWishlist(id) {
  return getWishlist().includes(String(id));
}

function toggleWishlist(id) {
  const sid = String(id);
  const w = getWishlist();
  const idx = w.indexOf(sid);

  if (idx === -1) w.push(sid);
  else w.splice(idx, 1);

  saveWishlist(w);
  refreshWishCount();
  return isInWishlist(sid);
}

function refreshWishCount() {
  const el = document.getElementById('navWishCount');
  if (el) el.textContent = getWishlist().length;
}

// ---------- IMAGE UPLOAD (Admin) ----------
async function uploadImage(productId, formData) {
  const token = resolveToken();
  const id = Number(productId);

  const res = await fetch(`${API_URL}/admin/products/${id}/images`, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token },
    body: formData,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || 'Image upload failed');
  return data;
}

// ---------- WHATSAPP ORDER ----------
function sendWhatsAppOrder(cart, details = {}) {
  const safeCart = Array.isArray(cart) ? cart : [];

  const items = safeCart.map(i =>
    `• ${i.name} × ${i.quantity} = ₹${i.price * i.quantity}`
  ).join('\n');

  const subtotal = safeCart.reduce((s, i) => s + i.price * i.quantity, 0);
  const total = subtotal + 40;

  const message = `
🛒 *New Order — Pallvi's Crochet*

👤 Name: ${details.name || ''}
📞 Phone: ${details.phone || ''}
📍 Address: ${details.address || ''}
⏰ Delivery: ${details.time || ''}
💳 Payment: ${details.payment || ''}

*Items:*
${items || '(no items)'}

*Subtotal:* ₹${subtotal}
*Delivery:* ₹40
*TOTAL: ₹${total}*

Please confirm my order! 🙏
  `.trim();

  const waNumber = '919876543210'; // Change to Pallvi's real WhatsApp number
  const url = `https://wa.me/${waNumber}?text=${encodeURIComponent(message)}`;
  window.open(url, '_blank');
}