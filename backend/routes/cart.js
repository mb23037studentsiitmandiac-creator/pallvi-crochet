const express = require('express');
const { getDB } = require('../config/db');
const auth = require('../middleware/auth');

const router = express.Router();

// All cart routes require authentication
router.use(auth);

// ---------- HELPERS ----------
function parseProductId(input) {
  if (input === null || input === undefined) return NaN;
  if (typeof input === 'object') {
    const val = input.id ?? input._id ?? input.productId ?? input.product_id;
    return Number(val);
  }
  return Number(input);
}

function getOrCreateCart(db, userId) {
  let cart = db.prepare('SELECT * FROM carts WHERE user_id = ?').get(userId);
  if (!cart) {
    const result = db.prepare('INSERT INTO carts (user_id) VALUES (?)').run(userId);
    cart = { id: result.lastInsertRowid, user_id: userId };
  }
  return cart;
}

function getFullCart(db, cartId) {
  const rows = db.prepare(`
    SELECT
      ci.product_id,
      ci.quantity,
      p.name,
      p.price,
      p.icon,
      p.image_url,
      p.category,
      p.color,
      p.stock
    FROM cart_items ci
    JOIN products p ON p.id = ci.product_id
    WHERE ci.cart_id = ?
    ORDER BY ci.id ASC
  `).all(cartId);

  const items = rows.map(r => ({
    productId: {
      _id: r.product_id,
      id: r.product_id,
      name: r.name,
      price: r.price,
      icon: r.icon || 'fa-crochet',
      image_url: r.image_url || '',
      category: r.category,
      color: r.color,
      stock: r.stock,
    },
    quantity: r.quantity,
    // flat aliases for convenience
    name: r.name,
    price: r.price,
    icon: r.icon || 'fa-crochet',
    image_url: r.image_url || '',
  }));

  const subtotal = rows.reduce((s, r) => s + r.price * r.quantity, 0);
  const deliveryCharge = 40;

  return {
    id: cartId,
    items,
    subtotal,
    deliveryCharge,
    total: subtotal + deliveryCharge,
  };
}

// ---------- GET /api/cart ----------
router.get('/', (req, res) => {
  try {
    const db = getDB();
    const cart = getOrCreateCart(db, req.userId);
    res.json(getFullCart(db, cart.id));
  } catch (err) {
    console.error('GET /cart error:', err);
    res.status(500).json({ message: err.message });
  }
});

// ---------- POST /api/cart  { productId, quantity } ----------
router.post('/', (req, res) => {
  try {
    const { quantity = 1 } = req.body || {};
    const productId = parseProductId(
      req.body?.productId ?? req.body?.id ?? req.body?._id
    );
    const qty = Math.max(1, parseInt(quantity, 10) || 1);

    if (!Number.isInteger(productId) || productId <= 0) {
      return res.status(400).json({ message: 'Invalid productId' });
    }

    const db = getDB();
    const product = db.prepare('SELECT id, name, stock FROM products WHERE id = ?').get(productId);
    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }

    if (product.stock !== undefined && product.stock !== null && product.stock <= 0) {
      return res.status(400).json({ message: 'Product is out of stock' });
    }

    const cart = getOrCreateCart(db, req.userId);
    const existing = db.prepare(
      'SELECT id, quantity FROM cart_items WHERE cart_id = ? AND product_id = ?'
    ).get(cart.id, productId);

    if (existing) {
      db.prepare('UPDATE cart_items SET quantity = ? WHERE id = ?')
        .run(existing.quantity + qty, existing.id);
    } else {
      db.prepare('INSERT INTO cart_items (cart_id, product_id, quantity) VALUES (?, ?, ?)')
        .run(cart.id, productId, qty);
    }

    res.status(201).json(getFullCart(db, cart.id));
  } catch (err) {
    console.error('POST /cart error:', err);
    res.status(500).json({ message: err.message });
  }
});

// ---------- PUT /api/cart/:productId  { quantity } ----------
router.put('/:productId', (req, res) => {
  try {
    const productId = parseProductId(req.params.productId);
    const quantity = parseInt(req.body?.quantity, 10);

    if (!Number.isInteger(productId) || productId <= 0) {
      return res.status(400).json({ message: 'Invalid productId' });
    }
    if (isNaN(quantity)) {
      return res.status(400).json({ message: 'Invalid quantity' });
    }

    const db = getDB();
    const cart = getOrCreateCart(db, req.userId);

    const existing = db.prepare(
      'SELECT id FROM cart_items WHERE cart_id = ? AND product_id = ?'
    ).get(cart.id, productId);

    if (!existing) {
      return res.status(404).json({ message: 'Item not in cart' });
    }

    if (quantity <= 0) {
      db.prepare('DELETE FROM cart_items WHERE id = ?').run(existing.id);
    } else {
      db.prepare('UPDATE cart_items SET quantity = ? WHERE id = ?').run(quantity, existing.id);
    }

    res.json(getFullCart(db, cart.id));
  } catch (err) {
    console.error('PUT /cart error:', err);
    res.status(500).json({ message: err.message });
  }
});

// ---------- DELETE /api/cart/:productId ----------
router.delete('/:productId', (req, res) => {
  try {
    const productId = parseProductId(req.params.productId);
    if (!Number.isInteger(productId) || productId <= 0) {
      return res.status(400).json({ message: 'Invalid productId' });
    }

    const db = getDB();
    const cart = getOrCreateCart(db, req.userId);

    db.prepare('DELETE FROM cart_items WHERE cart_id = ? AND product_id = ?')
      .run(cart.id, productId);

    res.json(getFullCart(db, cart.id));
  } catch (err) {
    console.error('DELETE /cart error:', err);
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;