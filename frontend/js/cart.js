// ============================================
// Pallvi's Crochet — Cart + Checkout + Map (v6)
// Complete, safe, uses api.js getCart()
// ============================================

let map = null;
let marker = null;
let selectedCoords = null;

// ---------- ESCAPE HELPER ----------
function escapeHtmlCart(text) {
  if (text === null || text === undefined) return '';
  const div = document.createElement('div');
  div.textContent = String(text);
  return div.innerHTML;
}

// ---------- SAFE CART FETCH ----------
async function fetchCartNormalized() {
  try {
    // Prefer api.js getCart() which already normalizes items
    if (typeof getCart === 'function') {
      const c = await getCart();
      return Array.isArray(c) ? c : [];
    }

    // Fallback direct API call
    const raw = await api('/cart');
    let items = [];

    if (Array.isArray(raw)) items = raw;
    else if (raw && Array.isArray(raw.items)) items = raw.items;
    else if (raw && raw.data && Array.isArray(raw.data.items)) items = raw.data.items;

    return items.map(i => {
      const p = (i.productId && typeof i.productId === 'object')
        ? i.productId
        : (i.product && typeof i.product === 'object' ? i.product : (i || {}));

      return {
        productId: Number(p.id ?? p._id ?? i.productId ?? i.product_id ?? 0),
        name: p.name ?? i.name ?? 'Product',
        price: Number(p.price ?? i.price ?? 0),
        icon: p.icon ?? i.icon ?? 'fa-crochet',
        image_url: p.image_url ?? i.image_url ?? '',
        quantity: Number(i.quantity ?? 1),
      };
    }).filter(x => x.productId > 0 && x.quantity > 0);
  } catch (err) {
    console.error('Cart fetch failed:', err);
    return [];
  }
}

// ---------- RENDER CART PAGE ----------
async function renderCartPage() {
  const container = document.getElementById('cartItemsContainer');
  if (!container) return;

  container.innerHTML = '<div class="loading">Loading cart...</div>';

  try {
    const cart = await fetchCartNormalized();

    if (cart.length === 0) {
      container.innerHTML = `
        <div class="empty-cart">
          <i class="fas fa-shopping-basket"></i>
          <p>Your cart is empty.</p>
          <p><a href="shop.html">Continue shopping →</a></p>
        </div>
      `;
      updateSummary(0);
      return;
    }

    container.innerHTML = cart.map(item => {
      const imgHtml = item.image_url
        ? `<img src="http://localhost:5000${item.image_url}" alt="">`
        : `<i class="fas ${item.icon || 'fa-crochet'}"></i>`;

      return `
        <div class="cart-item">
          <div class="cart-item-img">${imgHtml}</div>
          <div class="cart-item-info">
            <div class="cart-item-name">${escapeHtmlCart(item.name)}</div>
            <div class="cart-item-meta">₹${item.price} each</div>
            <div class="qty-control">
              <button type="button" data-id="${item.productId}" data-delta="-1">−</button>
              <span>${item.quantity}</span>
              <button type="button" data-id="${item.productId}" data-delta="1">+</button>
            </div>
          </div>
          <div class="cart-item-price">₹${item.price * item.quantity}</div>
          <button type="button" class="remove-btn" data-id="${item.productId}" title="Remove">
            <i class="fas fa-trash-alt"></i>
          </button>
        </div>
      `;
    }).join('');

    // --- Quantity controls ---
    container.querySelectorAll('.qty-control button').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = Number(btn.dataset.id);
        const delta = parseInt(btn.dataset.delta, 10);

        try {
          const cartNow = await fetchCartNormalized();
          const item = cartNow.find(i => i.productId === id);
          if (!item) return;

          const newQty = item.quantity + delta;
          await updateCartQty(id, newQty);
          renderCartPage();
        } catch (err) {
          alert(err.message || 'Could not update quantity');
        }
      });
    });

    // --- Remove item ---
    container.querySelectorAll('.remove-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        try {
          await removeFromCart(Number(btn.dataset.id));
          renderCartPage();
        } catch (err) {
          alert(err.message || 'Could not remove item');
        }
      });
    });

    const subtotal = cart.reduce((s, i) => s + i.price * i.quantity, 0);
    updateSummary(subtotal);

  } catch (err) {
    const msg = (err.message || '').toLowerCase();

    if (msg.includes('token') || msg.includes('authorization')) {
      container.innerHTML = `
        <div class="empty-cart">
          <i class="fas fa-lock"></i>
          <p>Please <a href="login.html">login</a> to view your cart.</p>
        </div>`;
    } else {
      container.innerHTML = `
        <div class="empty-cart">
          <i class="fas fa-exclamation-triangle"></i>
          <p>${escapeHtmlCart(err.message || 'Could not load cart')}</p>
        </div>`;
    }
    updateSummary(0);
  }
}

// ---------- UPDATE SUMMARY ----------
function updateSummary(subtotal) {
  const delivery = 40;
  const total = subtotal + delivery;

  const subEl = document.getElementById('summarySubtotal');
  const totEl = document.getElementById('summaryTotal');
  const btn   = document.getElementById('placeOrderBtn');
  const waBtn = document.getElementById('whatsappOrderBtn');

  if (subEl) subEl.textContent = `₹${subtotal}`;
  if (totEl) totEl.textContent = `₹${total}`;

  const hasItems = subtotal > 0;
  if (btn) btn.disabled = !hasItems;
  if (waBtn) waBtn.disabled = !hasItems;
}

// ---------- MAP (Leaflet) ----------
function initMap() {
  const mapEl = document.getElementById('map');
  if (!mapEl) return;

  if (typeof L === 'undefined') {
    console.warn('Leaflet not loaded — map disabled');
    mapEl.innerHTML = '<div style="padding:2rem;text-align:center;color:#8b7a6a;">Map unavailable. Please enter address manually.</div>';
    return;
  }

  try {
    map = L.map('map').setView([19.0760, 72.8777], 12);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap contributors',
    }).addTo(map);

    map.on('click', (e) => {
      const { lat, lng } = e.latlng;
      selectedCoords = { lat: +lat.toFixed(5), lng: +lng.toFixed(5) };

      if (marker) marker.setLatLng(e.latlng);
      else marker = L.marker(e.latlng).addTo(map);

      const coordsEl = document.getElementById('mapCoords');
      if (coordsEl) {
        coordsEl.textContent = `📍 Selected: ${selectedCoords.lat}, ${selectedCoords.lng}`;
      }

      const addrInput = document.getElementById('delAddress');
      if (addrInput && !addrInput.value.trim()) {
        addrInput.value = `Lat ${selectedCoords.lat}, Lng ${selectedCoords.lng}`;
      }
    });
  } catch (err) {
    console.error('Map init failed:', err);
  }
}

// ---------- RAZORPAY (optional) ----------
async function openRazorpay() {
  const user = typeof getCurrentUser === 'function' ? getCurrentUser() : null;
  const paymentData = await api('/payment/create-order', { method: 'POST' });

  if (!paymentData || !paymentData.orderId) {
    throw new Error('Payment setup failed');
  }

  return new Promise((resolve, reject) => {
    if (typeof window.Razorpay === 'undefined') {
      reject(new Error('Razorpay not loaded'));
      return;
    }

    const options = {
      key: paymentData.keyId,
      amount: paymentData.amount,
      currency: paymentData.currency,
      name: "Pallvi's Crochet",
      description: 'Handmade Crochet Order',
      order_id: paymentData.orderId,
      handler: async function (response) {
        try {
          await api('/payment/verify', {
            method: 'POST',
            body: JSON.stringify({
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            }),
          });
          resolve({ success: true, paymentId: response.razorpay_payment_id });
        } catch (err) {
          reject(err);
        }
      },
      prefill: {
        name: user?.name || '',
        email: user?.email || '',
        contact: user?.phone || '',
      },
      theme: { color: '#b88a60' },
      modal: {
        ondismiss: () => reject(new Error('Payment cancelled')),
      },
    };

    const rzp = new window.Razorpay(options);
    rzp.open();
  });
}

// ---------- CHECKOUT FORM + WHATSAPP ----------
document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('checkoutForm');
  if (!form) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    const name    = document.getElementById('delName').value.trim();
    const phone   = document.getElementById('delPhone').value.trim();
    const address = document.getElementById('delAddress').value.trim();
    const time    = document.getElementById('delTime').value;
    const payment = document.getElementById('payMethod').value;

    if (!name || !phone || !address) {
      alert('Please fill all delivery details.');
      return;
    }
    if (!selectedCoords) {
      alert('Please pick your location on the map.');
      return;
    }

    const btn = document.getElementById('placeOrderBtn');
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Processing...';

    try {
      // Razorpay for online payments (if loaded and keys set)
      if ((payment === 'UPI' || payment === 'Card') && typeof window.Razorpay !== 'undefined') {
        try {
          await openRazorpay();
        } catch (payErr) {
          if ((payErr.message || '').toLowerCase().includes('cancel')) {
            btn.disabled = false;
            btn.innerHTML = '<i class="fas fa-check-circle"></i> Place Order';
            return;
          }
          console.warn('Razorpay skipped:', payErr.message);
        }
      }

      // Create order
      const order = await api('/orders', {
        method: 'POST',
        body: JSON.stringify({
          address,
          phone,
          coords: selectedCoords,
          deliveryTime: time,
          paymentMethod: payment,
        }),
      });

      if (!order || typeof order !== 'object') {
        throw new Error('Invalid order response from server');
      }

      const orderId = order.id ?? order._id ?? 'N/A';
      const orderTotal = order.total ?? 0;

      const msgEl = document.getElementById('orderSuccessMsg');
      if (msgEl) {
        msgEl.innerHTML =
          `Order <b>#${String(orderId).padStart(6, '0')}</b><br>` +
          `Total: <b>₹${orderTotal}</b><br>` +
          `Payment: <b>${escapeHtmlCart(payment)}</b>`;
      }

      const modal = document.getElementById('orderSuccessModal');
      if (modal) modal.style.display = 'flex';

      if (typeof refreshCartCount === 'function') await refreshCartCount();

    } catch (err) {
      console.error('Order error:', err);
      alert(err.message || 'Order failed. Please try again.');
    } finally {
      btn.disabled = false;
      btn.innerHTML = '<i class="fas fa-check-circle"></i> Place Order';
    }
  });

  // WhatsApp button
  const waBtn = document.getElementById('whatsappOrderBtn');
  if (waBtn) {
    waBtn.addEventListener('click', async () => {
      try {
        const cart = await fetchCartNormalized();
        if (cart.length === 0) {
          alert('Your cart is empty. Add items first.');
          return;
        }

        const name    = document.getElementById('delName').value.trim();
        const phone   = document.getElementById('delPhone').value.trim();
        const address = document.getElementById('delAddress').value.trim();
        const time    = document.getElementById('delTime').value;
        const payment = document.getElementById('payMethod').value;

        if (!name || !phone || !address) {
          alert('Please fill delivery details first.');
          return;
        }

        if (typeof sendWhatsAppOrder === 'function') {
          sendWhatsAppOrder(cart, { name, phone, address, time, payment });
        } else {
          alert('WhatsApp helper not loaded');
        }
      } catch (err) {
        alert(err.message || 'Could not open WhatsApp');
      }
    });
  }
});