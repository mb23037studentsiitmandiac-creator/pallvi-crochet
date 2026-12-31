// ============================================
// Pallvi's Crochet — Wishlist Page (v3)
// Uses SQLite `id` (not `_id`), string-safe compare
// ============================================

async function wishlistAddToCart(productId) {
  try {
    await api('/cart', {
      method: 'POST',
      body: JSON.stringify({ productId: Number(productId), quantity: 1 }),
    });
    await refreshCartCount();
    return true;
  } catch (err) {
    const msg = (err.message || '').toLowerCase();
    if (msg.includes('token') || msg.includes('authorization')) {
      alert('Please login to add items to your cart.');
      location.href = 'login.html';
    } else {
      alert(err.message || 'Could not add to cart');
    }
    return false;
  }
}

async function renderWishlist() {
  const grid = document.getElementById('wishlistGrid');
  if (!grid) return;

  const ids = getWishlist().map(String);

  if (ids.length === 0) {
    grid.innerHTML = `
      <div class="empty-cart" style="grid-column:1/-1;">
        <i class="fas fa-heart"></i>
        <p>Your wishlist is empty.</p>
        <p><a href="shop.html">Browse products →</a></p>
      </div>
    `;
    return;
  }

  grid.innerHTML = '<div class="loading">Loading wishlist...</div>';

  try {
    const allProducts = await api('/products');
    const list = allProducts.filter(p => ids.includes(String(p.id ?? p._id)));

    if (list.length === 0) {
      grid.innerHTML = `
        <div class="empty-cart" style="grid-column:1/-1;">
          <i class="fas fa-heart"></i>
          <p>Wishlist items are no longer available.</p>
          <p><a href="shop.html">Browse products →</a></p>
        </div>`;
      return;
    }

    grid.innerHTML = list.map(p => {
      const pid = p.id ?? p._id;
      const outOfStock = (p.stock ?? 1) <= 0;
      const imgHtml = p.image_url
        ? `<img src="http://localhost:5000${p.image_url}" alt="${escapeHtmlWish(p.name)}">`
        : `<i class="fas ${p.icon || 'fa-crochet'}"></i>`;

      return `
        <div class="product-card ${outOfStock ? 'out-of-stock' : ''}">
          <button class="wish-btn active" data-id="${pid}" title="Remove from wishlist">
            <i class="fas fa-heart"></i>
          </button>
          ${outOfStock ? '<span class="stock-badge out">Out of Stock</span>' : ''}
          <div class="product-img" data-id="${pid}">${imgHtml}</div>
          <div class="product-body">
            <div class="product-title" data-id="${pid}">${escapeHtmlWish(p.name)}</div>
            <div class="product-cat">${escapeHtmlWish(p.category)} · ${escapeHtmlWish(p.color || '')}</div>
            <div class="product-price">₹${p.price}</div>
            <button class="btn-add" data-id="${pid}" ${outOfStock ? 'disabled' : ''}>
              <i class="fas fa-cart-plus"></i> ${outOfStock ? 'Out of Stock' : 'Add to Cart'}
            </button>
          </div>
        </div>
      `;
    }).join('');

    // Add to cart
    grid.querySelectorAll('.btn-add').forEach(btn => {
      btn.addEventListener('click', async () => {
        if (btn.disabled) return;
        btn.disabled = true;
        const original = btn.innerHTML;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Adding...';

        const ok = await wishlistAddToCart(btn.dataset.id);
        if (ok) {
          btn.innerHTML = '<i class="fas fa-check"></i> Added!';
          setTimeout(() => {
            btn.disabled = false;
            btn.innerHTML = '<i class="fas fa-cart-plus"></i> Add to Cart';
          }, 900);
        } else {
          btn.disabled = false;
          btn.innerHTML = original;
        }
      });
    });

    // Remove from wishlist
    grid.querySelectorAll('.wish-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleWishlist(btn.dataset.id);
        renderWishlist();
      });
    });

    // Go to product detail
    grid.querySelectorAll('.product-img, .product-title').forEach(el => {
      el.addEventListener('click', () => {
        location.href = 'product.html?id=' + el.dataset.id;
      });
    });

  } catch (err) {
    grid.innerHTML = `
      <div class="empty-cart" style="grid-column:1/-1;">
        <i class="fas fa-exclamation-triangle"></i>
        <p>${escapeHtmlWish(err.message)}</p>
      </div>`;
  }
}

function escapeHtmlWish(text) {
  if (!text) return '';
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}