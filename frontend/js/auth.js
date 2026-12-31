// ============================================
// Pallvi's Crochet — Auth (v14 — Per-tab sessions)
// Admin: localStorage (shared)
// Customer: sessionStorage (per tab)
// ============================================

function isAdminContext() {
  const path = (location.pathname || '').toLowerCase();
  return path.includes('admin');
}

function isAuthContext() {
  const path = (location.pathname || '').toLowerCase();
  return path.includes('login') || path.includes('signup');
}

// ---------- STORAGE HELPERS ----------
function getCustomerToken() { return sessionStorage.getItem('customer_token'); }
function getCustomerUser() {
  try {
    const raw = sessionStorage.getItem('customer_user');
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}
function setCustomerSession(token, user) {
  sessionStorage.setItem('customer_token', token);
  sessionStorage.setItem('customer_user', JSON.stringify(user));
}
function clearCustomerSession() {
  sessionStorage.removeItem('customer_token');
  sessionStorage.removeItem('customer_user');
}

function getAdminToken() { return localStorage.getItem('admin_token'); }
function getAdminUser() {
  try {
    const raw = localStorage.getItem('admin_user');
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}
function setAdminSession(token, user) {
  localStorage.setItem('admin_token', token);
  localStorage.setItem('admin_user', JSON.stringify(user));
}
function clearAdminSession() {
  localStorage.removeItem('admin_token');
  localStorage.removeItem('admin_user');
}

// ---------- GET TOKEN ----------
function getToken() {
  if (isAdminContext()) return getAdminToken();
  return getCustomerToken();
}

// ---------- CURRENT USER ----------
function getCurrentUser() {
  if (isAdminContext()) return getAdminUser();
  return getCustomerUser();
}

// ---------- SAVE SESSION ----------
function saveSession(token, user) {
  if (!token || !user) return;
  if (user.role === 'admin') setAdminSession(token, user);
  else setCustomerSession(token, user);
}

// ---------- LOGOUT ----------
function logout() {
  if (isAdminContext()) clearAdminSession();
  else clearCustomerSession();
  // Also clear legacy keys from earlier versions
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  localStorage.removeItem('customer_token');
  localStorage.removeItem('customer_user');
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
  if (!getCurrentUser()) { location.href = 'login.html'; return false; }
  return true;
}
function requireAdmin() {
  const user = getCurrentUser();
  if (!user || user.role !== 'admin') { location.href = 'admin-login.html'; return false; }
  return true;
}

// ⭐ Enforce role per page:
//   - Admin pages → admin must be logged in (localStorage)
//   - Customer pages → customer must be logged in (sessionStorage)
//   - No cross-tab redirects!
function enforceRolePage() {
  if (isAuthContext()) return;

  if (isAdminContext()) {
    // Admin page → admin session required
    if (!getAdminUser() || getAdminUser().role !== 'admin') {
      location.href = 'admin-login.html';
    }
    return;
  }
  // Customer page → do NOT redirect based on admin session in another tab
  // Customers stay where they are; guests can browse (login required only for cart etc.)
}

// ---------- NAVBAR ----------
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

function escapeHtmlAuth(text) {
  if (text === null || text === undefined) return '';
  const div = document.createElement('div');
  div.textContent = String(text);
  return div.innerHTML;
}