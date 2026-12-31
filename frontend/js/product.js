// ============================================
// Pallvi's Crochet — Product Detail (v3)
// Uses SQLite `id` (not `_id`), gallery, stock
// ============================================

// ---------- SAFE CART ADD ----------
async function productAddToCart(productId) {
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

async function renderProductDetail() {
  const main = document.getElementById('productMain');
  const params = new URLSearchParams(location.search);
  const id = params.get('id');

  if (!id) {
    main.innerHTML = `
      <div class="loading">
        <p>No product selected.</p>
        <a href="shop.html" class="btn-primary" style="margin-top:1rem;">
          <i class="fas fa-store"></i> Back to Shop
        </a>
      </div>`;
    return;
  }

  main.innerHTML = '<div class="loading">Loading product...</div>';

  try {
    const product = await api('/products/' + id);
    const pid = product.id ?? product._id;
    const wished = isInWishlist(pid);
    const outOfStock = (product.stock ?? 1) <= 0;

    // Build image gallery
    const images = (product.images && product.images.length > 0)
      ? product.images
      : (product.image_url ? [product.image_url] : []);

    let mainImgHtml;
    if (images.length > 0) {
      mainImgHtml = `<img src="http://localhost:5000${images[0]}" alt="${escapeHtmlProduct(product.name)}">`;
    } else {
      mainImgHtml = `<i class="fas ${product.icon || 'fa-crochet'}"></i>`;
    }

    const thumbsHtml = images.length > 1
      ? `<div class="thumb-strip">
           ${images.map((url, i) => `
             <img src="http://localhost:5000${url}"
                  class="thumb ${i === 0 ? 'active' : ''}"
                  data-url="${url}"
                  alt="Product image ${i + 1}">
           `).join('')}
         </div>`
      : '';

    main.innerHTML = `
      <a href="shop.html" class="back-btn">
        <i class="fas fa-arrow-left"></i> Back to shop
      </a>

      <div class="product-detail">
        <div>
          <div class="detail-img" id="mainImage">${mainImgHtml}</div>
          ${thumbsHtml}
        </div>

        <div class="detail-info">
          <div class="detail-cat">${escapeHtmlProduct(product.category)} · ${escapeHtmlProduct(product.color || '')}</div>
          <h1>${escapeHtmlProduct(product.name)}</h1>
          <div class="detail-price">₹${product.price}</div>
          <p class="detail-desc">${escapeHtmlProduct(product.desc || '')}</p>

          ${outOfStock
            ? '<p class="out-of-stock-msg"><i class="fas fa-exclamation-circle"></i> Currently Out of Stock</p>'
            : ''}

          <div class="detail-actions">
            <button class="btn-primary" id="addToCartBtn" ${outOfStock ? 'disabled' : ''}>
              <i class="fas fa-cart-plus"></i>
              ${outOfStock ? 'Out of Stock' : 'Add to Cart'}
            </button>
            <button class="btn-wish ${wished ? 'active' : ''}" id="wishBtn">
              <i class="fas fa-heart"></i>
              ${wished ? 'Wishlisted' : 'Add to Wishlist'}
            </button>
          </div>

          <div class="detail-meta">
            ${product.hours ? `<span><i class="fas fa-clock"></i> Takes ${escapeHtmlProduct(product.hours)} to make</span>` : ''}
            <span><i class="fas fa-truck"></i> Home delivery in 3–5 days</span>
            <span><i class="fas fa-shield-alt"></i> Secure payment: COD / UPI / Card</span>
            <span><i class="fas fa-hand-holding-heart"></i> 100% handmade by Pallvi</span>
            ${product.badges && product.badges.length
              ? `<span><i class="fas fa-star"></i> ${product.badges.map(b => escapeHtmlProduct(b)).join(' · ')}</span>`
              : ''}
          </div>
        </div>
      </div>
    `;

    // --- Thumbnail click: switch main image ---
    main.querySelectorAll('.thumb').forEach(thumb => {
      thumb.addEventListener('click', () => {
        main.querySelectorAll('.thumb').forEach(t => t.classList.remove('active'));
        thumb.classList.add('active');
        document.getElementById('mainImage').innerHTML =
          `<img src="http://localhost:5000${thumb.dataset.url}" alt="${escapeHtmlProduct(product.name)}">`;
      });
    });

    // --- Add to cart ---
    const addBtn = document.getElementById('addToCartBtn');
    if (addBtn) {
      addBtn.addEventListener('click', async (e) => {
        if (outOfStock) return;
        addBtn.disabled = true;
        const original = addBtn.innerHTML;
        addBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Adding...';

        const ok = await productAddToCart(pid);
        if (ok) {
          addBtn.innerHTML = '<i class="fas fa-check"></i> Added to Cart!';
          setTimeout(() => {
            addBtn.disabled = false;
            addBtn.innerHTML = '<i class="fas fa-cart-plus"></i> Add to Cart';
          }, 1200);
        } else {
          addBtn.disabled = false;
          addBtn.innerHTML = original;
        }
      });
    }

    // --- Wishlist toggle ---
    const wishBtn = document.getElementById('wishBtn');
    if (wishBtn) {
      wishBtn.addEventListener('click', () => {
        const active = toggleWishlist(pid);
        wishBtn.classList.toggle('active', active);
        wishBtn.innerHTML = active
          ? '<i class="fas fa-heart"></i> Wishlisted'
          : '<i class="fas fa-heart"></i> Add to Wishlist';
      });
    }

  } catch (err) {
    main.innerHTML = `
      <div class="loading">
        <p>${escapeHtmlProduct(err.message)}</p>
        <a href="shop.html" class="btn-primary" style="margin-top:1rem;">
          <i class="fas fa-store"></i> Back to Shop
        </a>
      </div>`;
  }
}

// ---------- HELPER: escape HTML ----------
function escapeHtmlProduct(text) {
  if (!text) return '';
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}