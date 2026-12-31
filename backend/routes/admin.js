const express = require('express');
const { getDB } = require('../config/db');
const auth = require('../middleware/auth');
const { adminOnly } = require('../middleware/auth');
const { upload } = require('../utils/upload');
const { sendMail, statusUpdateEmail } = require('../utils/email');

const router = express.Router();
router.use(auth, adminOnly);

// ---------- STATS ----------
router.get('/stats', (req, res) => {
  try {
    const db = getDB();
    res.json({
      totalOrders: db.prepare('SELECT COUNT(*) as c FROM orders').get().c,
      pendingOrders: db.prepare("SELECT COUNT(*) as c FROM orders WHERE order_status = 'Placed'").get().c,
      deliveredOrders: db.prepare("SELECT COUNT(*) as c FROM orders WHERE order_status = 'Delivered'").get().c,
      revenue: db.prepare("SELECT COALESCE(SUM(total), 0) as s FROM orders WHERE order_status != 'Cancelled'").get().s,
      totalUsers: db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'customer'").get().c,
      totalProducts: db.prepare('SELECT COUNT(*) as c FROM products').get().c,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ---------- LIST ALL ORDERS ----------
router.get('/orders', (req, res) => {
  try {
    const db = getDB();
    const orders = db.prepare(`
      SELECT o.*, u.name as user_name, u.email as user_email
      FROM orders o
      JOIN users u ON u.id = o.user_id
      ORDER BY o.created_at DESC
    `).all();

    const itemStmt = db.prepare('SELECT * FROM order_items WHERE order_id = ?');

    res.json(orders.map(o => ({
      ...o,
      _id: o.id,
      user: { name: o.user_name, email: o.user_email },
      items: itemStmt.all(o.id) || [],
      deliveryTime: o.delivery_time,
      paymentMethod: o.payment_method,
      paymentStatus: o.payment_status,
      orderStatus: o.order_status,
      courierName: o.courier_name || '',
      trackingNumber: o.tracking_number || '',
      estimatedDelivery: o.estimated_delivery || '',
      createdAt: o.created_at,
    })));
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ---------- UPDATE ORDER STATUS ----------
router.put('/orders/:id/status', async (req, res) => {
  try {
    const { status } = req.body;
    const valid = ['Placed', 'Confirmed', 'Shipped', 'Out for Delivery', 'Delivered', 'Cancelled'];
    if (!valid.includes(status)) return res.status(400).json({ message: 'Invalid status' });

    const db = getDB();
    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id);
    if (!order) return res.status(404).json({ message: 'Order not found' });

    db.prepare('UPDATE orders SET order_status = ? WHERE id = ?').run(status, req.params.id);

    // Restore stock if cancelled from admin
    if (status === 'Cancelled' && order.order_status !== 'Cancelled') {
      const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(order.id) || [];
      const restore = db.prepare('UPDATE products SET stock = stock + ? WHERE id = ?');
      for (const i of items) {
        if (i.product_id) restore.run(i.quantity, i.product_id);
      }
    }

    const user = db.prepare('SELECT name, email FROM users WHERE id = ?').get(order.user_id);
    if (user && user.email) sendMail(statusUpdateEmail(order, user, status)).catch(() => {});

    res.json({ message: 'Status updated', status });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ---------- ⭐ UPDATE TRACKING DETAILS ----------
router.put('/orders/:id/tracking', (req, res) => {
  try {
    const { courierName, trackingNumber, estimatedDelivery } = req.body || {};
    const db = getDB();
    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id);
    if (!order) return res.status(404).json({ message: 'Order not found' });

    db.prepare(`
      UPDATE orders SET
        courier_name = COALESCE(?, courier_name),
        tracking_number = COALESCE(?, tracking_number),
        estimated_delivery = COALESCE(?, estimated_delivery)
      WHERE id = ?
    `).run(
      courierName || null,
      trackingNumber || null,
      estimatedDelivery || null,
      req.params.id
    );

    res.json({
      message: 'Tracking details updated',
      courierName: courierName ?? order.courier_name ?? '',
      trackingNumber: trackingNumber ?? order.tracking_number ?? '',
      estimatedDelivery: estimatedDelivery ?? order.estimated_delivery ?? '',
    });
  } catch (err) {
    console.error('Tracking update error:', err);
    res.status(500).json({ message: err.message });
  }
});

// ---------- LIST PRODUCTS ----------
router.get('/products', (req, res) => {
  try {
    const db = getDB();
    const rows = db.prepare('SELECT * FROM products ORDER BY created_at DESC').all();
    const imgStmt = db.prepare('SELECT url FROM product_images WHERE product_id = ? ORDER BY sort_order');
    res.json(rows.map(r => ({
      ...r,
      badges: JSON.parse(r.badges || '[]'),
      images: imgStmt.all(r.id).map(i => i.url),
    })));
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ---------- CREATE PRODUCT ----------
router.post('/products', (req, res) => {
  try {
    const { name, category, color, price, icon, desc, stock, hours } = req.body;
    if (!name || !category || !price) {
      return res.status(400).json({ message: 'Name, category and price required' });
    }
    const db = getDB();
    const result = db.prepare(`
      INSERT INTO products (name, category, color, price, icon, desc, stock, hours, badges)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      name, category, color || '', price, icon || 'fa-crochet',
      desc || '', stock || 10, hours || '', JSON.stringify(['Handmade'])
    );

    const product = db.prepare('SELECT * FROM products WHERE id = ?').get(result.lastInsertRowid);
    product.badges = JSON.parse(product.badges);
    product.images = [];
    res.status(201).json(product);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ---------- UPDATE PRODUCT ----------
router.put('/products/:id', (req, res) => {
  try {
    const { name, category, color, price, icon, desc, stock, hours } = req.body;
    const db = getDB();
    const existing = db.prepare('SELECT id FROM products WHERE id = ?').get(req.params.id);
    if (!existing) return res.status(404).json({ message: 'Product not found' });

    db.prepare(`
      UPDATE products SET
        name = COALESCE(?, name),
        category = COALESCE(?, category),
        color = COALESCE(?, color),
        price = COALESCE(?, price),
        icon = COALESCE(?, icon),
        desc = COALESCE(?, desc),
        stock = COALESCE(?, stock),
        hours = COALESCE(?, hours)
      WHERE id = ?
    `).run(name, category, color, price, icon, desc, stock, hours, req.params.id);

    const product = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
    product.badges = JSON.parse(product.badges || '[]');
    product.images = db.prepare('SELECT url FROM product_images WHERE product_id = ? ORDER BY sort_order')
      .all(product.id).map(i => i.url);
    res.json(product);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ---------- DELETE PRODUCT ----------
router.delete('/products/:id', (req, res) => {
  try {
    const db = getDB();
    const result = db.prepare('DELETE FROM products WHERE id = ?').run(req.params.id);
    if (result.changes === 0) return res.status(404).json({ message: 'Product not found' });
    res.json({ message: 'Product deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ---------- UPLOAD PRODUCT IMAGE ----------
router.post('/products/:id/images', upload.single('image'), (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: 'No image uploaded' });
    const db = getDB();
    const productId = req.params.id;
    const existing = db.prepare('SELECT id FROM products WHERE id = ?').get(productId);
    if (!existing) return res.status(404).json({ message: 'Product not found' });

    const url = '/uploads/' + req.file.filename;
    db.prepare('INSERT INTO product_images (product_id, url) VALUES (?, ?)').run(productId, url);

    const current = db.prepare('SELECT image_url FROM products WHERE id = ?').get(productId);
    if (!current.image_url) {
      db.prepare('UPDATE products SET image_url = ? WHERE id = ?').run(url, productId);
    }

    res.json({ url });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ---------- DELETE PRODUCT IMAGE ----------
router.delete('/products/:id/images', (req, res) => {
  try {
    const { url } = req.body;
    const db = getDB();
    db.prepare('DELETE FROM product_images WHERE product_id = ? AND url = ?').run(req.params.id, url);

    const current = db.prepare('SELECT image_url FROM products WHERE id = ?').get(req.params.id);
    if (current && current.image_url === url) {
      const next = db.prepare('SELECT url FROM product_images WHERE product_id = ? ORDER BY sort_order LIMIT 1').get(req.params.id);
      db.prepare('UPDATE products SET image_url = ? WHERE id = ?').run(next ? next.url : '', req.params.id);
    }

    res.json({ message: 'Image deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;