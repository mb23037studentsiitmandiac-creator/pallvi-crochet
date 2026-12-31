const express = require('express');
const crypto = require('crypto');
const Razorpay = require('razorpay');
const { getDB } = require('../config/db');
const auth = require('../middleware/auth');

const router = express.Router();

function getRazorpay() {
  return new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID,
    key_secret: process.env.RAZORPAY_KEY_SECRET,
  });
}

// POST /api/payment/create-order
router.post('/create-order', auth, async (req, res) => {
  try {
    const db = getDB();
    const cart = db.prepare('SELECT id FROM carts WHERE user_id = ?').get(req.userId);
    if (!cart) return res.status(400).json({ message: 'Cart is empty' });

    const items = db.prepare(`
      SELECT ci.quantity, p.price
      FROM cart_items ci
      JOIN products p ON p.id = ci.product_id
      WHERE ci.cart_id = ?
    `).all(cart.id);

    if (items.length === 0) return res.status(400).json({ message: 'Cart is empty' });

    const subtotal = items.reduce((s, i) => s + i.price * i.quantity, 0);
    const amount = (subtotal + 40) * 100;

    const razorpay = getRazorpay();
    const order = await razorpay.orders.create({
      amount,
      currency: 'INR',
      receipt: 'rcpt_' + Date.now(),
    });

    res.json({
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId: process.env.RAZORPAY_KEY_ID,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Failed to create payment order' });
  }
});

// POST /api/payment/verify
router.post('/verify', auth, (req, res) => {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

    const expectedSignature = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');

    if (expectedSignature !== razorpay_signature) {
      return res.status(400).json({ message: 'Payment verification failed' });
    }

    res.json({ success: true, paymentId: razorpay_payment_id });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;