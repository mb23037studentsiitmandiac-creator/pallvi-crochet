// ============================================
// Pallvi's Crochet — Auth Logic (v12 — Final)
// Admin can browse customer pages
// Customer cannot access admin pages
// Sessions are role-scoped and independent
// ============================================

// ---------- PAGE CONTEXT ----------
function isAdminContext() {
  const path = (location.pathname || '').toLowerCase();
  return path.includes('admin');
}

function isAuthContext() {
  const path = (location.pathname || '').toLowerCase();
  return path.includes('login') || path.includes('signup');
}

// ---------- KEY PREFIX ----------
function sessionPrefix() {
  return isAdminContext() ? 'admin_' : 'customer_';
}

// ---------- GET TOKEN ----------
function getToken() {
  if (isAdminContext()) {
    return localStorage.getItem('admin_token') || localStorage.getItem('customer_token');
  }
  return localStorage.getItem('customer_token');
}

// ---------- CURRENT USER ----------
function getCurrentUser() {
  try {
    const prefix = sessionPrefix();
    let raw = localStorage.getItem(prefix + 'user');

    // Admin pages can still read the admin user directly
    if (!raw && isAdminContext()) {
      raw = localStorage.getItem('admin_user');
    }

    // Non-admin pages: if no customer session but admin is logged in,
    // return the admin user so admin can browse the shop
    if (!raw && !isAdminContext()) {
      const adminRaw = localStorage.getItem('admin_user');
      if (adminRaw) {
        const adminUser = JSON.parse(adminRaw);
        if (adminUser.role === 'admin') return adminUser;
      }
      raw = localStorage.getItem('user');
    }

    if (!raw) return null;

    const user = JSON.parse(raw);

    // Admin pages: only accept an admin user
    if (isAdminContext() && user.role !== 'admin') {
      const adminRaw = localStorage.getItem('admin_user');
      if (adminRaw) {
        const adminUser = JSON.parse(adminRaw);
        if (adminUser.role === 'admin') return adminUser;
      }
      return null;
    }

    return user;
  } catch {
    return null;
  }
}

// ---------- SAVE SESSION ----------
function saveSession(token, user) {
  if (!token || !user) return;
  const prefix = user.role === 'admin' ? 'admin_' : 'customer_';
  localStorage.setItem(prefix + 'token', token);
  localStorage.setItem(prefix + 'user', JSON.stringify(user));
  localStorage.setItem('token', token);
  localStorage.setItem('user', JSON.stringify(user));
}

// ---------- LOGOUT ----------
function logout() {
  if (isAdminContext()) {
    localStorage.removeItem('admin_token');
    localStorage.removeItem('admin_user');
  } else {
    localStorage.removeItem('customer_token');
    localStorage.removeItem('customer_user');
  }
  localStorage.removeItem('token');
  localStorage.removeItem('user');
}

// ---------- LOGIN ----------
async function handleLogin(e) {
  e.preventDefault();
  const email    = document.getElementById('loginEmail').value.trim();
  const password = document.getElementById('loginPassword').value;
  const errEl    = document.getElementById('loginError');
  errEl.textContent = '';

  if (!email || !password) {
    errEl.textContent = 'Please enter email and password.';
    return;
  }

  try {
    const data = await api('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });

    saveSession(data.token, data.user);

    if (data.user.role === 'admin') {
      location.href = 'admin.html';
    } else {
      location.href = 'shop.html';
    }
  } catch (err) {
    errEl.textContent = err.message || 'Invalid email or password.';
  }
}

// ---------- SIGNUP ----------
async function handleSignup(e) {
  e.preventDefault();
  const name     = document.getElementById('signupName').value.trim();
  const email    = document.getElementById('signupEmail').value.trim();
  const phone    = document.getElementById('signupPhone').value.trim();
  const password = document.getElementById('signupPassword').value;
  const errEl    = document.getElementById('signupError');
  errEl.textContent = '';

  if (!name || !email || !phone || password.length < 6) {
    errEl.textContent = 'Please fill all fields (password ≥ 6 chars).';
    return;
  }
  if (!/^[0-9]{10}$/.test(phone)) {
    errEl.textContent = 'Phone must be exactly 10 digits.';
    return;
  }

  try {
    const data = await api('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, phone, password }),
    });
    saveSession(data.token, data.user);
    location.href = 'shop.html';
  } catch (err) {
    errEl.textContent = err.message || 'Signup failed. Please try again.';
  }
}

// ---------- GUARDS ----------
function requireLogin() {
  if (!getCurrentUser()) {
    location.href = 'login.html';
    return false;
  }
  return true;
}

function requireAdmin() {
  const user = getCurrentUser();
  if (!user || user.role !== 'admin') {
    location.href = 'admin-login.html';
    return false;
  }
  return true;
}

// ⭐ Strict guard:
//   - Admin pages require admin session → else redirect to admin-login
//   - Customer pages are open to admin too (no forced redirect)
function enforceRolePage() {
  if (isAuthContext()) return; // skip login/signup pages

  if (isAdminContext()) {
    const adminRaw = localStorage.getItem('admin_user');
    const adminUser = adminRaw ? JSON.parse(adminRaw) : null;
    if (!adminUser || adminUser.role !== 'admin') {
      location.href = 'admin-login.html';
    }
    return;
  }

  // Customer pages: everyone can browse (admin or customer)
  // No forced redirect here
}

// ---------- NAVBAR AUTH STATE ----------
function updateNavAuth() {
  const user = getCurrentUser();

  const loginLink  = document.getElementById('navLogin');
  const signupLink = document.getElementById('navSignup');
  if (!loginLink || !signupLink) return;

  if (!user) {
    loginLink.style.display = '';
    signupLink.style.display = '';
    return;
  }

  loginLink.style.display = 'none';
  signupLink.style.display = 'none';

  if (document.getElementById('profileWrapper')) return;

  const navRight = loginLink.parentElement;
  const wrapper = document.createElement('div');
  wrapper.id = 'profileWrapper';
  wrapper.className = 'profile-wrapper';

  // Admin Panel link: only on admin pages
  const adminLinkHtml =
    user.role === 'admin' && isAdminContext()
      ? `<a href="admin.html"><i class="fas fa-cog"></i> Admin Panel</a>`
      : '';

  wrapper.innerHTML = `
    <button class="profile-btn" id="profileBtn" type="button" aria-haspopup="true" aria-expanded="false">
      <i class="fas fa-user-circle"></i>
      <span>${user.name ? user.name.split(' ')[0] : 'Account'}</span>
      <i class="fas fa-chevron-down"></i>
    </button>
    <div class="profile-dropdown" id="profileDropdown">
      <div class="profile-dropdown-header">
        <strong>${escapeHtmlAuth(user.name || '')}</strong>
        <span>${escapeHtmlAuth(user.email || '')}</span>
      </div>
      ${adminLinkHtml}
      <a href="profile.html"><i class="fas fa-user-circle"></i> My Profile</a>
      <a href="orders.html"><i class="fas fa-box"></i> My Orders</a>
      <a href="wishlist.html"><i class="fas fa-heart"></i> Wishlist</a>
      <a href="cart.html"><i class="fas fa-shopping-cart"></i> Cart</a>
      <button type="button" class="logout-item" id="profileLogout">
        <i class="fas fa-sign-out-alt"></i> Logout
      </button>
    </div>
  `;

  const cartLink = navRight.querySelector('.cart-link');
  if (cartLink) navRight.insertBefore(wrapper, cartLink);
  else navRight.appendChild(wrapper);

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
    const wasAdmin = user.role === 'admin' || isAdminContext();
    logout();
    location.href = wasAdmin ? 'admin-login.html' : 'index.html';
  });
}

// ---------- ESCAPE ----------
function escapeHtmlAuth(text) {
  if (text === null || text === undefined) return '';
  const div = document.createElement('div');
  div.textContent = String(text);
  return div.innerHTML;
}