// ============================================
// Pallvi's Crochet — Admin Panel Logic (v9)
// Strict guard: admin-only page
// ============================================

function initAdmin() {
  enforceRolePage(); // ⭐ admin page guard (redirects non-admin)

  const user = getCurrentUser();
  if (!user || user.role !== 'admin') return;

  injectAdminProfileDropdown(user);
  loadStats();
  loadOrders();
  loadProducts();
  setupTabs();
  setupProductForm();
}

// ---------- PROFILE DROPDOWN ----------
function injectAdminProfileDropdown(user) {
  const oldLogout = document.getElementById('navLogout');
  if (oldLogout) oldLogout.style.display = 'none';

  if (document.getElementById('profileWrapper')) return;

  const navRight = document.querySelector('.navbar .nav-right');
  if (!navRight) return;

  const wrapper = document.createElement('div');
  wrapper.id = 'profileWrapper';
  wrapper.className = 'profile-wrapper';
  wrapper.innerHTML = `
    <button class="profile-btn" id="profileBtn" type="button" aria-haspopup="true" aria-expanded="false">
      <i class="fas fa-user-shield"></i>
      <span>${escapeHtmlAdmin((user.name || 'Admin').split(' ')[0])}</span>
      <i class="fas fa-chevron-down"></i>
    </button>
    <div class="profile-dropdown" id="profileDropdown">
      <div class="profile-dropdown-header">
        <strong>${escapeHtmlAdmin(user.name || 'Admin')}</strong>
        <span>${escapeHtmlAdmin(user.email || '')}</span>
      </div>
      <a href="admin.html"><i class="fas fa-cog"></i> Admin Dashboard</a>
      <button type="button" class="logout-item" id="profileLogout">
        <i class="fas fa-sign-out-alt"></i> Logout
      </button>
    </div>
  `;

  navRight.appendChild(wrapper);

  const btn = document.getElementById('profileBtn');
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    const isOpen = wrapper.classList.toggle('open');
    btn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
  });

  document.addEventListener('click', (e) => {
    if (!wrapper.contains(e.target)) {
      wrapper.classList.remove('open');
      btn.setAttribute('aria-expanded', 'false');
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      wrapper.classList.remove('open');
      btn.setAttribute('aria-expanded', 'false');
    }
  });

  document.getElementById('profileLogout').addEventListener('click', (e) => {
    e.preventDefault();
    logout();
    location.href = 'admin-login.html';
  });
}

// ---------- TABS ----------
function setupTabs() {
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.admin-section').forEach(s => s.classList.remove('active'));
      btn.classList.add('active');
      const tab = document.getElementById('tab-' + btn.dataset.tab);
      if (tab) tab.classList.add('active');
    });
  });
}

// ---------- STATS ----------
async function loadStats() {
  try {
    const s = await api('/admin/stats');
    setText('statTotalOrders', s.totalOrders ?? 0);
    setText('statPending', s.pendingOrders ?? 0);
    setText('statDelivered', s.deliveredOrders ?? 0);
    setText('statRevenue', '₹' + (s.revenue ?? 0));
    setText('statUsers', s.totalUsers ?? 0);
    setText('statProducts', s.totalProducts ?? 0);
  } catch (err) {
    console.error('Stats load error:', err);
  }
}

function setText(id, val) {
  const el = document.getElementById(id);
  if (el) el.textContent = val;
}

// ---------- ORDERS ----------
async function loadOrders() {
  const container = document.getElementById('adminOrdersContainer');
  if (!container) return;
  container.innerHTML = '<div class="loading">Loading orders...</div>';

  try {
    const orders = await api('/admin/orders');

    if (!Array.isArray(orders) || orders.length === 0) {
      container.innerHTML = `
        <div class="empty-cart">
          <i class="fas fa-box-open"></i>
          <p>No orders yet.</p>
          <p>Orders will appear here when customers place them.</p>
        </div>`;
      return;
    }

    const statuses = ['Placed', 'Confirmed', 'Shipped', 'Out for Delivery', 'Delivered', 'Cancelled'];
    const couriers = ['India Post', 'Delhivery', 'BlueDart', 'DTDC', 'Ekart', 'Other'];

    container.innerHTML = orders.map(o => {
      const date = new Date(o.createdAt || o.created_at || Date.now()).toLocaleString('en-IN', {
        dateStyle: 'medium', timeStyle: 'short'
      });
      const currentStatus = o.orderStatus || o.order_status || 'Placed';
      const sClass = statusClass(currentStatus);
      const uName = o.user?.name || 'Guest';
      const uEmail = o.user?.email || '';
      const items = Array.isArray(o.items) ? o.items : [];
      const orderId = o.id ?? o._id;
      const courierName = o.courierName || o.courier_name || '';
      const trackingNumber = o.trackingNumber || o.tracking_number || '';
      const estimatedDelivery = o.estimatedDelivery || o.estimated_delivery || '';

      return `
        <div class="admin-order-card">
          <div class="admin-order-header">
            <div>
              <strong>#${String(orderId).padStart(6, '0')}</strong>
              <span class="order-date" style="margin-left:0.8rem;">${date}</span>
            </div>
            <span class="order-status ${sClass}">${escapeHtmlAdmin(currentStatus)}</span>
          </div>

          <div class="admin-order-meta">
            <span><i class="fas fa-user"></i> ${escapeHtmlAdmin(uName)} (${escapeHtmlAdmin(uEmail)})</span>
            <span><i class="fas fa-phone"></i> ${escapeHtmlAdmin(o.phone)}</span>
            <span><i class="fas fa-map-pin"></i> ${escapeHtmlAdmin(o.address)}</span>
            <span><i class="fas fa-credit-card"></i> ${escapeHtmlAdmin(o.paymentMethod || o.payment_method || 'COD')} (${escapeHtmlAdmin(o.paymentStatus || o.payment_status || 'pending')})</span>
          </div>

          <div class="admin-order-items">
            ${items.map(i => `
              <div class="order-item-row">
                <span>${escapeHtmlAdmin(i.name)} × ${i.quantity}</span>
                <span>₹${i.price * i.quantity}</span>
              </div>
            `).join('')}
          </div>

          <div class="admin-tracking-row">
            <label><i class="fas fa-shipping-fast"></i> Tracking:</label>
            <select class="track-courier" data-order-id="${orderId}">
              <option value="">— Courier —</option>
              ${couriers.map(c => `<option value="${c}" ${c === courierName ? 'selected' : ''}>${c}</option>`).join('')}
            </select>
            <input type="text" class="track-number" data-order-id="${orderId}" placeholder="Tracking number" value="${escapeHtmlAdmin(trackingNumber)}">
            <input type="date" class="track-eta" data-order-id="${orderId}" value="${escapeHtmlAdmin(estimatedDelivery)}" title="Estimated delivery">
            <button class="btn-save-tracking" data-order-id="${orderId}">
              <i class="fas fa-save"></i> Save
            </button>
          </div>

          <div class="admin-order-footer">
            <strong>Total: ₹${o.total ?? 0}</strong>
            <div class="admin-status-controls">
              <label>Update status:</label>
              <select data-order-id="${orderId}" class="status-update-select">
                ${statuses.map(s => `<option value="${s}" ${s === currentStatus ? 'selected' : ''}>${s}</option>`).join('')}
              </select>
              <button class="btn-update-status" data-order-id="${orderId}">
                <i class="fas fa-check"></i> Update
              </button>
            </div>
          </div>
        </div>
      `;
    }).join('');

    // Status update
    document.querySelectorAll('.btn-update-status').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.orderId;
        const select = document.querySelector(`.status-update-select[data-order-id="${id}"]`);
        const status = select ? select.value : 'Placed';

        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';

        try {
          await api(`/admin/orders/${id}/status`, {
            method: 'PUT',
            body: JSON.stringify({ status }),
          });
          loadStats();
          loadOrders();
        } catch (err) {
          alert(err.message || 'Update failed');
          btn.disabled = false;
          btn.innerHTML = '<i class="fas fa-check"></i> Update';
        }
      });
    });

    // Tracking save
    document.querySelectorAll('.btn-save-tracking').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.orderId;
        const courierName = document.querySelector(`.track-courier[data-order-id="${id}"]`)?.value || '';
        const trackingNumber = document.querySelector(`.track-number[data-order-id="${id}"]`)?.value.trim() || '';
        const estimatedDelivery = document.querySelector(`.track-eta[data-order-id="${id}"]`)?.value || '';

        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';

        try {
          await api(`/admin/orders/${id}/tracking`, {
            method: 'PUT',
            body: JSON.stringify({ courierName, trackingNumber, estimatedDelivery }),
          });
          alert('✅ Tracking details saved');
          loadOrders();
        } catch (err) {
          alert(err.message || 'Could not save tracking');
          btn.disabled = false;
          btn.innerHTML = '<i class="fas fa-save"></i> Save';
        }
      });
    });

  } catch (err) {
    console.error('Orders load error:', err);
    container.innerHTML = `
      <div class="empty-cart">
        <i class="fas fa-exclamation-triangle"></i>
        <p>Could not load orders: ${escapeHtmlAdmin(err.message)}</p>
      </div>`;
  }
}

function statusClass(status) {
  if (status === 'Delivered') return 'delivered';
  if (status === 'Cancelled') return 'cancelled';
  if (status === 'Placed') return 'pending';
  return 'shipped';
}

// ---------- PRODUCTS ----------
async function loadProducts() {
  const container = document.getElementById('adminProductsContainer');
  if (!container) return;
  container.innerHTML = '<div class="loading">Loading products...</div>';

  try {
    const products = await api('/admin/products');

    if (!Array.isArray(products) || products.length === 0) {
      container.innerHTML = `
        <div class="empty-cart">
          <i class="fas fa-box-open"></i>
          <p>No products yet. Click "Add Product" to create your first one.</p>
        </div>`;
      return;
    }

    container.innerHTML = `
      <div class="admin-products-grid">
        ${products.map(p => {
          const pid = p.id ?? p._id;
          const imgUrl = p.image_url || '';
          return `
            <div class="admin-product-card">
              <div class="admin-product-img">
                ${imgUrl
                  ? `<img src="http://localhost:5000${imgUrl}" alt="${escapeHtmlAdmin(p.name)}">`
                  : `<i class="fas ${p.icon || 'fa-crochet'}"></i>`}
              </div>
              <div class="admin-product-body">
                <strong>${escapeHtmlAdmin(p.name)}</strong>
                <small>${escapeHtmlAdmin(p.category)} · ${escapeHtmlAdmin(p.color || '')}</small>
                <div class="admin-product-price">₹${p.price ?? 0}</div>
                <div class="admin-product-stock">
                  ${p.stock === 0
                    ? '<span style="color:#c0392b;font-weight:600;">Out of Stock</span>'
                    : `Stock: ${p.stock ?? 0}`}
                </div>
                <div class="admin-product-actions">
                  <button class="btn-edit-product" data-id="${pid}">
                    <i class="fas fa-edit"></i> Edit
                  </button>
                  <button class="btn-delete-product" data-id="${pid}" title="Delete">
                    <i class="fas fa-trash"></i>
                  </button>
                </div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;

    document.querySelectorAll('.btn-edit-product').forEach(btn => {
      btn.addEventListener('click', () => {
        const p = products.find(x => String(x.id ?? x._id) === String(btn.dataset.id));
        if (p) openProductModal(p);
      });
    });

    document.querySelectorAll('.btn-delete-product').forEach(btn => {
      btn.addEventListener('click', async () => {
        if (!confirm('Delete this product? This cannot be undone.')) return;
        try {
          await api('/admin/products/' + btn.dataset.id, { method: 'DELETE' });
          loadStats();
          loadProducts();
        } catch (err) {
          alert(err.message);
        }
      });
    });

  } catch (err) {
    console.error('Products load error:', err);
    container.innerHTML = `
      <div class="empty-cart">
        <i class="fas fa-exclamation-triangle"></i>
        <p>Could not load products: ${escapeHtmlAdmin(err.message)}</p>
      </div>`;
  }
}

// ---------- PRODUCT FORM ----------
let currentProduct = null;

function setupProductForm() {
  const addBtn   = document.getElementById('addProductBtn');
  const closeBtn = document.getElementById('closeModalBtn');
  const form     = document.getElementById('productForm');

  if (addBtn)   addBtn.addEventListener('click', () => openProductModal(null));
  if (closeBtn) closeBtn.addEventListener('click', closeProductModal);
  if (form)     form.addEventListener('submit', saveProduct);
}

function openProductModal(product) {
  currentProduct = product;
  const modal = document.getElementById('productModal');
  if (!modal) return;

  document.getElementById('modalTitle').textContent = product ? 'Edit Product' : 'Add Product';
  document.getElementById('productId').value   = product ? (product.id ?? product._id) : '';
  document.getElementById('pName').value       = product?.name || '';
  document.getElementById('pCategory').value   = product?.category || 'Toys';
  document.getElementById('pPrice').value      = product?.price ?? '';
  document.getElementById('pStock').value      = product?.stock ?? 10;
  document.getElementById('pColor').value      = product?.color || '';
  document.getElementById('pHours').value      = product?.hours || '';
  document.getElementById('pDesc').value       = product?.desc || '';

  const fileInput = document.getElementById('imageInput');
  if (fileInput) fileInput.value = '';

  const preview = document.getElementById('imagePreview');
  const images = Array.isArray(product?.images) ? product.images : [];

  if (images.length > 0) {
    preview.innerHTML = images.map(url => `
      <div class="img-item">
        <img src="http://localhost:5000${url}" alt="">
        <button type="button" class="img-remove" data-url="${url}" title="Remove image">
          <i class="fas fa-times"></i>
        </button>
      </div>
    `).join('');

    preview.querySelectorAll('.img-remove').forEach(btn => {
      btn.addEventListener('click', async () => {
        try {
          const pid = product.id ?? product._id;
          await api(`/admin/products/${pid}/images`, {
            method: 'DELETE',
            body: JSON.stringify({ url: btn.dataset.url }),
          });
          btn.parentElement.remove();
        } catch (err) {
          alert(err.message);
        }
      });
    });
  } else {
    preview.innerHTML = '';
  }

  modal.style.display = 'flex';
}

function closeProductModal() {
  const modal = document.getElementById('productModal');
  if (modal) modal.style.display = 'none';
  currentProduct = null;
}

async function saveProduct(e) {
  e.preventDefault();
  const id = document.getElementById('productId').value;

  const payload = {
    name:     document.getElementById('pName').value.trim(),
    category: document.getElementById('pCategory').value,
    price:    parseFloat(document.getElementById('pPrice').value),
    stock:    parseInt(document.getElementById('pStock').value, 10) || 0,
    color:    document.getElementById('pColor').value.trim(),
    hours:    document.getElementById('pHours').value.trim(),
    desc:     document.getElementById('pDesc').value.trim(),
  };

  if (!payload.name || !payload.category || !payload.price) {
    alert('Name, category and price are required.');
    return;
  }

  const submitBtn = document.querySelector('#productForm button[type="submit"]');
  const original = submitBtn ? submitBtn.innerHTML : '';
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Saving...';
  }

  try {
    let product;
    if (id) {
      product = await api('/admin/products/' + id, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
    } else {
      product = await api('/admin/products', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    }

    const fileInput = document.getElementById('imageInput');
    if (fileInput && fileInput.files.length > 0 && product) {
      const pid = product.id ?? product._id;
      for (const file of fileInput.files) {
        const formData = new FormData();
        formData.append('image', file);
        await uploadImage(pid, formData);
      }
    }

    closeProductModal();
    loadStats();
    loadProducts();
  } catch (err) {
    alert(err.message || 'Save failed');
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = original;
    }
  }
}

// ---------- ESCAPE ----------
function escapeHtmlAdmin(text) {
  if (text === null || text === undefined) return '';
  const div = document.createElement('div');
  div.textContent = String(text);
  return div.innerHTML;
}