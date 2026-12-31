// ============================================
// Pallvi's Crochet — Shop Page Logic (v3)
// Uses SQLite `id` (not `_id`), real images, stock
// ============================================

let currentSort = 'default';
let currentCategory = 'all';
let currentSearch = '';

// ---------- SAFE CART ADD (direct API) ----------
async function shopAddToCart(productId) {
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

// ---------- RENDER PRODUCTS ----------
async function renderShop() {
  const grid = document.getElementById('productGrid');
  if (!grid) return;

  grid.innerHTML = '<div class="loading">Loading products...</div>';

  try {
    const params = new URLSearchParams();
    if (currentCategory !== 'all') params.append('category', currentCategory);
    if (currentSearch) params.append('q', currentSearch);
    if (currentSort !== 'default') params.append('sort', currentSort);

    const products = await api('/products?' + params.toString());

    const titleEl = document.getElementById('shopTitle');
    if (titleEl) {
      titleEl.textContent =
        currentSearch ? `Search results for "${currentSearch}"` :
        currentCategory === 'all' ? 'All Handmade Products' : currentCategory;
    }

    if (!products || products.length === 0) {
      grid.innerHTML = `
        <div class="empty-cart" style="grid-column:1/-1;">
          <i class="fas fa-search"></i>
          <p>No products found.</p>
          <p><a href="shop.html">Clear filters →</a></p>
        </div>`;
      return;
    }

    grid.innerHTML = products.map(p => {
      const pid = p.id ?? p._id;
      const wished = isInWishlist(pid);
      const outOfStock = (p.stock ?? 1) <= 0;

      const imgHtml = p.image_url
        ? `<img src="http://localhost:5000${p.image_url}" alt="${escapeHtmlShop(p.name)}">`
        : `<i class="fas ${p.icon || 'fa-crochet'}"></i>`;

      return `
        <div class="product-card ${outOfStock ? 'out-of-stock' : ''}">
          <button class="wish-btn ${wished ? 'active' : ''}" data-id="${pid}" title="Wishlist">
            <i class="fas fa-heart"></i>
          </button>
          ${outOfStock ? '<span class="stock-badge out">Out of Stock</span>' : ''}
          <div class="product-img" data-id="${pid}">${imgHtml}</div>
          <div class="product-body">
            <div class="product-title" data-id="${pid}">${escapeHtmlShop(p.name)}</div>
            <div class="product-cat">${escapeHtmlShop(p.category)} · ${escapeHtmlShop(p.color || '')}</div>
            <div class="product-price">₹${p.price}</div>
            <button class="btn-add" data-id="${pid}" ${outOfStock ? 'disabled' : ''}>
              <i class="fas fa-cart-plus"></i> ${outOfStock ? 'Out of Stock' : 'Add to Cart'}
            </button>
          </div>
        </div>
      `;
    }).join('');

    // --- Add to cart ---
    grid.querySelectorAll('.btn-add').forEach(btn => {
      btn.addEventListener('click', async () => {
        if (btn.disabled) return;
        btn.disabled = true;
        const original = btn.innerHTML;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Adding...';

        const ok = await shopAddToCart(btn.dataset.id);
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

    // --- Wishlist toggle ---
    grid.querySelectorAll('.wish-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const active = toggleWishlist(btn.dataset.id);
        btn.classList.toggle('active', active);
      });
    });

    // --- Open product detail ---
    grid.querySelectorAll('.product-img, .product-title').forEach(el => {
      el.addEventListener('click', () => {
        location.href = 'product.html?id=' + el.dataset.id;
      });
    });

  } catch (err) {
    grid.innerHTML = `
      <div class="empty-cart" style="grid-column:1/-1;">
        <i class="fas fa-exclamation-triangle"></i>
        <p>Could not load products: ${escapeHtmlShop(err.message)}</p>
        <p><a href="shop.html">Retry →</a></p>
      </div>`;
  }
}

// ---------- INIT SHOP ----------
function initShop() {
  const params = new URLSearchParams(location.search);
  if (params.get('q'))   currentSearch = params.get('q');
  if (params.get('cat')) currentCategory = params.get('cat');

  const searchIn  = document.getElementById('searchInput');
  const searchBtn = document.getElementById('searchBtn');
  const sortSel   = document.getElementById('sortSelect');
  const catSel    = document.getElementById('categorySelect');
  const clearBtn  = document.getElementById('clearFilters');

  if (searchIn && currentSearch) searchIn.value = currentSearch;
  if (catSel && currentCategory !== 'all') catSel.value = currentCategory;

  if (sortSel) sortSel.addEventListener('change', e => {
    currentSort = e.target.value;
    renderShop();
  });

  if (catSel) catSel.addEventListener('change', e => {
    currentCategory = e.target.value;
    renderShop();
  });

  if (searchBtn) searchBtn.addEventListener('click', () => {
    currentSearch = searchIn.value.trim();
    renderShop();
  });

  if (searchIn) searchIn.addEventListener('keypress', e => {
    if (e.key === 'Enter') {
      currentSearch = searchIn.value.trim();
      renderShop();
    }
  });

  if (clearBtn) clearBtn.addEventListener('click', () => {
    currentSort = 'default';
    currentCategory = 'all';
    currentSearch = '';
    if (sortSel) sortSel.value = 'default';
    if (catSel) catSel.value = 'all';
    if (searchIn) searchIn.value = '';
    renderShop();
  });

  renderShop();
}

// ---------- HELPER: escape HTML ----------
function escapeHtmlShop(text) {
  if (!text) return '';
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}