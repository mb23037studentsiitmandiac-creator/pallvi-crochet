// ---------- PRODUCTS ----------
const PRODUCTS = [
    { id: 'p1',  name: 'Crochet Sunflower',  category: 'Accessories', color: 'Yellow',      price: 299,  icon: 'fa-sun',        desc: 'Hand-crocheted sunflower that never wilts. Perfect for desks, gifts and sunny vibes.' },
    { id: 'p2',  name: 'Amigurumi Bear',     category: 'Toys',        color: 'Brown',       price: 649,  icon: 'fa-bear',       desc: 'Soft amigurumi bear, made with love and premium cotton yarn. A cuddly friend for all ages.' },
    { id: 'p3',  name: 'Crochet Tote Bag',   category: 'Bags',        color: 'Beige',       price: 799,  icon: 'fa-shopping-bag', desc: 'Sturdy, stylish crochet tote. Fits books, groceries and everything in between.' },
    { id: 'p4',  name: 'Baby Blanket',       category: 'Home',        color: 'Pastel Blue', price: 1299, icon: 'fa-bed',        desc: 'Ultra-soft baby blanket, gentle on skin and warm for winters. A perfect newborn gift.' },
    { id: 'p5',  name: 'Crochet Keychain',   category: 'Accessories', color: 'Multi',       price: 149,  icon: 'fa-key',        desc: 'Cute mini crochet keychain. Add a splash of colour to your keys or bag.' },
    { id: 'p6',  name: 'Coaster Set (4)',    category: 'Home',        color: 'Cream',       price: 399,  icon: 'fa-mug-hot',    desc: 'Set of 4 handmade coasters. Protect your tables in style.' },
    { id: 'p7',  name: 'Crochet Bunny',      category: 'Toys',        color: 'White',       price: 549,  icon: 'fa-paw',        desc: 'Fluffy crochet bunny with floppy ears. A sweet companion for kids and adults alike.' },
    { id: 'p8',  name: 'Crochet Purse',      category: 'Bags',        color: 'Pink',        price: 699,  icon: 'fa-handbag',    desc: 'Elegant crochet purse with a secure clasp. Perfect for parties and daily use.' },
    { id: 'p9',  name: 'Crochet Flower Pot', category: 'Home',        color: 'Green',       price: 449,  icon: 'fa-seedling',   desc: 'Decorative crochet flower pot cover. Brighten up any corner of your home.' },
    { id: 'p10', name: 'Crochet Hair Clip',  category: 'Accessories', color: 'Red',         price: 129,  icon: 'fa-ribbon',     desc: 'Handmade crochet hair clip. A lovely accessory for every hairstyle.' },
  ];
  
  const DELIVERY_CHARGE = 40;
  
  // ---------- STORAGE KEYS ----------
  const LS_USERS   = 'pallvi_users';
  const LS_SESSION = 'pallvi_session';
  const LS_CART    = 'pallvi_cart';
  const LS_ORDERS  = 'pallvi_orders';
  const LS_WISHLIST= 'pallvi_wishlist';
  
  function lsGet(key, fallback) {
    try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; }
    catch { return fallback; }
  }
  function lsSet(key, val) { localStorage.setItem(key, JSON.stringify(val)); }
  
  // ---------- USERS / SESSION ----------
  function getUsers() { return lsGet(LS_USERS, []); }
  function saveUsers(u) { lsSet(LS_USERS, u); }
  function getCurrentUser() { return lsGet(LS_SESSION, null); }
  function setCurrentUser(u) { lsSet(LS_SESSION, u); }
  function logout() { localStorage.removeItem(LS_SESSION); }
  
  // ---------- CART ----------
  function getCart() { return lsGet(LS_CART, []); }
  function saveCart(c) { lsSet(LS_CART, c); }
  
  function addToCart(productId, qty = 1) {
    const cart = getCart();
    const product = PRODUCTS.find(p => p.id === productId);
    if (!product) return;
    const existing = cart.find(i => i.productId === productId);
    if (existing) existing.quantity += qty;
    else cart.push({ productId: product.id, name: product.name, price: product.price, icon: product.icon, quantity: qty });
    saveCart(cart);
    updateNavCartCount();
  }
  
  function removeFromCart(productId) {
    saveCart(getCart().filter(i => i.productId !== productId));
    updateNavCartCount();
  }
  
  function updateCartQty(productId, delta) {
    const cart = getCart();
    const item = cart.find(i => i.productId === productId);
    if (!item) return;
    item.quantity += delta;
    if (item.quantity <= 0) saveCart(cart.filter(i => i.productId !== productId));
    else saveCart(cart);
    updateNavCartCount();
  }
  
  function getCartTotalItems() { return getCart().reduce((s, i) => s + i.quantity, 0); }
  function getCartSubtotal() { return getCart().reduce((s, i) => s + i.price * i.quantity, 0); }
  function getCartTotal() { return getCartSubtotal() + DELIVERY_CHARGE; }
  
  // ---------- WISHLIST ----------
  function getWishlist() { return lsGet(LS_WISHLIST, []); }
  function saveWishlist(w) { lsSet(LS_WISHLIST, w); }
  function isInWishlist(productId) { return getWishlist().includes(productId); }
  function toggleWishlist(productId) {
    const w = getWishlist();
    const idx = w.indexOf(productId);
    if (idx === -1) w.push(productId);
    else w.splice(idx, 1);
    saveWishlist(w);
    updateNavWishCount();
    return isInWishlist(productId);
  }
  
  // ---------- ORDERS ----------
  function getOrders() { return lsGet(LS_ORDERS, []); }
  function saveOrders(o) { lsSet(LS_ORDERS, o); }
  
  function placeOrder({ name, phone, address, coords, time, payment }) {
    const user = getCurrentUser();
    const cart = getCart();
    const order = {
      id: 'ORD-' + Date.now(),
      userEmail: user ? user.email : 'guest',
      userName: name,
      phone, address, coords, time, payment,
      items: cart.map(i => ({ name: i.name, price: i.price, quantity: i.quantity, icon: i.icon })),
      subtotal: getCartSubtotal(),
      delivery: DELIVERY_CHARGE,
      total: getCartTotal(),
      status: 'Placed',
      date: new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }),
    };
    const orders = getOrders();
    orders.unshift(order);
    saveOrders(orders);
    saveCart([]);
    updateNavCartCount();
    return order;
  }
  
  // ---------- NAV HELPERS ----------
  function updateNavAuth() {
    const user = getCurrentUser();
    const loginLink = document.getElementById('navLogin');
    const signupLink = document.getElementById('navSignup');
    if (!loginLink) return;
    if (user) {
      loginLink.textContent = `Hi, ${user.name.split(' ')[0]}`;
      loginLink.href = 'orders.html';
      signupLink.textContent = 'Logout';
      signupLink.href = '#';
      signupLink.onclick = (e) => { e.preventDefault(); logout(); location.reload(); };
    }
  }
  function updateNavCartCount() {
    const el = document.getElementById('navCartCount');
    if (el) el.textContent = getCartTotalItems();
  }
  function updateNavWishCount() {
    const el = document.getElementById('navWishCount');
    if (el) el.textContent = getWishlist().length;
  }