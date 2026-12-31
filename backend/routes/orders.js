const express = require('express');
const { getDB } = require('../config/db');
const auth = require('../middleware/auth');
const { sendMail, orderConfirmationEmail } = require('../utils/email');

const router = express.Router();
router.use(auth);

// ---------- POST /api/orders (create order) ----------
router.post('/', (req, res) => {
  try {
    const { address, phone, coords, deliveryTime, paymentMethod } = req.body || {};

    if (!address || !phone) {
      return res.status(400).json({ message: 'Address and phone required' });
    }

    const db = getDB();
    const cart = db.prepare('SELECT id FROM carts WHERE user_id = ?').get(req.userId);
    if (!cart) return res.status(400).json({ message: 'Cart is empty' });

    const items = db.prepare(`
      SELECT
        ci.product_id,
        ci.quantity,
        p.name,
        p.price,
        p.icon,
        p.image_url
      FROM cart_items ci
      JOIN products p ON p.id = ci.product_id
      WHERE ci.cart_id = ?
    `).all(cart.id);

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: 'Cart is empty' });
    }

    // Check stock availability
    for (const i of items) {
      const prod = db.prepare('SELECT stock FROM products WHERE id = ?').get(i.product_id);
      if (!prod || prod.stock < i.quantity) {
        return res.status(400).json({
          message: `Insufficient stock for "${i.name}". Only ${prod?.stock ?? 0} left.`
        });
      }
    }

    const subtotal = items.reduce((s, i) => s + Number(i.price) * Number(i.quantity), 0);
    const deliveryCharge = 40;
    const total = subtotal + deliveryCharge;

    const insertOrder = db.prepare(`
      INSERT INTO orders
        (user_id, subtotal, delivery_charge, total, address, phone,
         coords_lat, coords_lng, delivery_time, payment_method, payment_status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertItem = db.prepare(`
      INSERT INTO order_items (order_id, product_id, name, price, icon, image_url, quantity)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const decrementStock = db.prepare('UPDATE products SET stock = stock - ? WHERE id = ?');
    const clearCart = db.prepare('DELETE FROM cart_items WHERE cart_id = ?');

    const tx = db.transaction(() => {
      const orderResult = insertOrder.run(
        req.userId,
        subtotal,
        deliveryCharge,
        total,
        address,
        phone,
        coords?.lat ?? null,
        coords?.lng ?? null,
        deliveryTime ?? null,
        paymentMethod || 'COD',
        paymentMethod === 'COD' ? 'pending' : 'paid'
      );

      const orderId = orderResult.lastInsertRowid;

      for (const i of items) {
        insertItem.run(
          orderId,
          i.product_id,
          i.name,
          i.price,
          i.icon || 'fa-crochet',
          i.image_url || null,
          i.quantity
        );
        decrementStock.run(i.quantity, i.product_id);
      }

      clearCart.run(cart.id);
      return orderId;
    });

    const orderId = tx();

    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
    const orderItems = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(orderId) || [];

    // Send confirmation email (non-blocking)
    try {
      const user = db.prepare('SELECT name, email FROM users WHERE id = ?').get(req.userId);
      if (user && user.email) {
        sendMail(orderConfirmationEmail(order, user)).catch(() => {});
      }
    } catch (_) {}

    res.status(201).json({
      ...order,
      _id: order.id,
      items: orderItems.map(i => ({
        name: i.name,
        price: i.price,
        icon: i.icon,
        image_url: i.image_url,
        quantity: i.quantity,
      })),
      deliveryTime: order.delivery_time,
      paymentMethod: order.payment_method,
      paymentStatus: order.payment_status,
      orderStatus: order.order_status,
      courierName: order.courier_name || '',
      trackingNumber: order.tracking_number || '',
      estimatedDelivery: order.estimated_delivery || '',
      createdAt: order.created_at,
    });

  } catch (err) {
    console.error('❌ POST /api/orders ERROR:', err);
    res.status(500).json({ message: err.message || 'Order failed' });
  }
});

// ---------- GET /api/orders (list user's orders) ----------
router.get('/', (req, res) => {
  try {
    const db = getDB();
    const orders = db.prepare(
      'SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC'
    ).all(req.userId) || [];

    const itemStmt = db.prepare('SELECT * FROM order_items WHERE order_id = ?');

    const result = orders.map(o => {
      const items = itemStmt.all(o.id) || [];
      return {
        ...o,
        _id: o.id,
        items: items.map(i => ({
          name: i.name,
          price: i.price,
          icon: i.icon,
          image_url: i.image_url,
          quantity: i.quantity,
        })),
        deliveryTime: o.delivery_time,
        paymentMethod: o.payment_method,
        paymentStatus: o.payment_status,
        orderStatus: o.order_status,
        courierName: o.courier_name || '',
        trackingNumber: o.tracking_number || '',
        estimatedDelivery: o.estimated_delivery || '',
        createdAt: o.created_at,
      };
    });

    res.json(result);

  } catch (err) {
    console.error('❌ GET /api/orders ERROR:', err);
    res.status(500).json({ message: err.message });
  }
});

// ---------- PUT /api/orders/:id/cancel ----------
router.put('/:id/cancel', (req, res) => {
  try {
    const db = getDB();
    const order = db.prepare(
      'SELECT * FROM orders WHERE id = ? AND user_id = ?'
    ).get(req.params.id, req.userId);

    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }

    const status = order.order_status || 'Placed';
    const cancellable = ['Placed', 'Confirmed'];

    if (!cancellable.includes(status)) {
      return res.status(400).json({
        message: `Cannot cancel order in "${status}" state. Only Placed or Confirmed orders can be cancelled.`
      });
    }

    const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(order.id) || [];

    const restoreStock = db.prepare('UPDATE products SET stock = stock + ? WHERE id = ?');
    const updateStatus = db.prepare(
      "UPDATE orders SET order_status = 'Cancelled', payment_status = CASE WHEN payment_status = 'paid' THEN 'refund_pending' ELSE payment_status END WHERE id = ?"
    );

    const tx = db.transaction(() => {
      for (const i of items) {
        if (i.product_id) {
          restoreStock.run(i.quantity, i.product_id);
        }
      }
      updateStatus.run(order.id);
    });

    tx();

    const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id);
    res.json({
      message: 'Order cancelled successfully',
      order: {
        ...updated,
        _id: updated.id,
        orderStatus: updated.order_status,
        paymentStatus: updated.payment_status,
      },
    });

  } catch (err) {
    console.error('❌ PUT /api/orders/:id/cancel ERROR:', err);
    res.status(500).json({ message: err.message });
  }
});

// ---------- GET /api/orders/:id ----------
router.get('/:id', (req, res) => {
  try {
    const db = getDB();
    const order = db.prepare(
      'SELECT * FROM orders WHERE id = ? AND user_id = ?'
    ).get(req.params.id, req.userId);

    if (!order) return res.status(404).json({ message: 'Order not found' });

    const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(order.id) || [];

    res.json({
      ...order,
      _id: order.id,
      items,
      deliveryTime: order.delivery_time,
      paymentMethod: order.payment_method,
      orderStatus: order.order_status,
      courierName: order.courier_name || '',
      trackingNumber: order.tracking_number || '',
      estimatedDelivery: order.estimated_delivery || '',
      createdAt: order.created_at,
    });

  } catch (err) {
    console.error('❌ GET /api/orders/:id ERROR:', err);
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;