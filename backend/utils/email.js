const nodemailer = require('nodemailer');

let transporter = null;

function getTransporter() {
  if (transporter) return transporter;

  if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
    console.warn('⚠️  Email not configured — skipping email sending');
    return null;
  }

  transporter = nodemailer.createTransport({
    host: process.env.EMAIL_HOST || 'smtp.gmail.com',
    port: parseInt(process.env.EMAIL_PORT || '587'),
    secure: false,
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS,
    },
  });
  return transporter;
}

async function sendMail({ to, subject, html }) {
  const t = getTransporter();
  if (!t) {
    console.log(`📧 [SKIP] Email to ${to}: ${subject}`);
    return;
  }
  try {
    await t.sendMail({
      from: process.env.EMAIL_FROM || process.env.EMAIL_USER,
      to,
      subject,
      html,
    });
    console.log(`📧 Email sent to ${to}: ${subject}`);
  } catch (err) {
    console.error('❌ Email failed:', err.message);
  }
}

// ---------- EMAIL TEMPLATES ----------

function welcomeEmail(user) {
  return {
    to: user.email,
    subject: '🧶 Welcome to Pallvi\'s Crochet!',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 20px;">
        <h1 style="color: #b88a60;">Welcome, ${user.name}! 🧶</h1>
        <p>Thank you for joining Pallvi's Crochet — a handmade marketplace where every piece is crafted with love.</p>
        <p>Here's what you can do now:</p>
        <ul>
          <li>🛍️ Browse our handmade crochet collection</li>
          <li>❤️ Save your favorites to your wishlist</li>
          <li>🚚 Order with delivery to your doorstep</li>
          <li>📦 Track your orders in real time</li>
        </ul>
        <a href="${process.env.FRONTEND_URL || 'http://localhost:3000'}/shop.html"
           style="display:inline-block; background:#b88a60; color:#fff; padding:12px 24px; border-radius:30px; text-decoration:none; font-weight:bold; margin-top:20px;">
          Start Shopping →
        </a>
        <p style="margin-top: 30px; color: #888; font-size: 14px;">
          Handmade with love by Pallvi 💖
        </p>
      </div>
    `,
  };
}

function orderConfirmationEmail(order, user) {
  const itemsHtml = order.items.map(i => `
    <tr>
      <td style="padding: 8px; border-bottom: 1px solid #eee;">${i.name} × ${i.quantity}</td>
      <td style="padding: 8px; border-bottom: 1px solid #eee; text-align: right;">₹${i.price * i.quantity}</td>
    </tr>
  `).join('');

  return {
    to: user.email,
    subject: `✅ Order #${String(order.id).padStart(6, '0')} confirmed — Pallvi's Crochet`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 20px;">
        <h1 style="color: #b88a60;">Order Confirmed! ✅</h1>
        <p>Hi ${user.name},</p>
        <p>Thank you for your order! Here's your confirmation:</p>

        <div style="background: #fdf6ef; padding: 16px; border-radius: 12px; margin: 20px 0;">
          <p style="margin: 0;"><strong>Order ID:</strong> #${String(order.id).padStart(6, '0')}</p>
          <p style="margin: 8px 0 0;"><strong>Date:</strong> ${new Date(order.created_at).toLocaleString('en-IN')}</p>
          <p style="margin: 8px 0 0;"><strong>Payment:</strong> ${order.payment_method}</p>
        </div>

        <table style="width: 100%; border-collapse: collapse;">
          <thead>
            <tr style="background: #f5e0c8;">
              <th style="padding: 8px; text-align: left;">Item</th>
              <th style="padding: 8px; text-align: right;">Total</th>
            </tr>
          </thead>
          <tbody>${itemsHtml}</tbody>
          <tfoot>
            <tr>
              <td style="padding: 8px; text-align: right;">Subtotal:</td>
              <td style="padding: 8px; text-align: right;">₹${order.subtotal}</td>
            </tr>
            <tr>
              <td style="padding: 8px; text-align: right;">Delivery:</td>
              <td style="padding: 8px; text-align: right;">₹${order.delivery_charge}</td>
            </tr>
            <tr style="font-weight: bold;">
              <td style="padding: 8px; text-align: right; border-top: 2px solid #b88a60;">Total:</td>
              <td style="padding: 8px; text-align: right; border-top: 2px solid #b88a60;">₹${order.total}</td>
            </tr>
          </tfoot>
        </table>

        <div style="background: #f0e3d4; padding: 16px; border-radius: 12px; margin: 20px 0;">
          <p style="margin: 0;"><strong>📍 Delivery Address:</strong></p>
          <p style="margin: 8px 0 0;">${order.address}</p>
          <p style="margin: 8px 0 0;"><strong>📞 Phone:</strong> ${order.phone}</p>
          <p style="margin: 8px 0 0;"><strong>⏰ Time:</strong> ${order.delivery_time || 'Any time'}</p>
        </div>

        <p>We'll notify you when your order ships. Track your order anytime:</p>
        <a href="${process.env.FRONTEND_URL || 'http://localhost:3000'}/orders.html"
           style="display:inline-block; background:#b88a60; color:#fff; padding:12px 24px; border-radius:30px; text-decoration:none; font-weight:bold; margin-top:10px;">
          View My Order →
        </a>

        <p style="margin-top: 30px; color: #888; font-size: 14px;">
          Handmade with love by Pallvi 💖
        </p>
      </div>
    `,
  };
}

function statusUpdateEmail(order, user, newStatus) {
  return {
    to: user.email,
    subject: `📦 Order #${String(order.id).padStart(6, '0')} — ${newStatus}`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 20px;">
        <h1 style="color: #b88a60;">Your Order is ${newStatus}! 🎉</h1>
        <p>Hi ${user.name},</p>
        <p>Great news — your order <strong>#${String(order.id).padStart(6, '0')}</strong> is now <strong>${newStatus}</strong>.</p>
        <a href="${process.env.FRONTEND_URL || 'http://localhost:3000'}/orders.html"
           style="display:inline-block; background:#b88a60; color:#fff; padding:12px 24px; border-radius:30px; text-decoration:none; font-weight:bold; margin-top:10px;">
          Track Order →
        </a>
        <p style="margin-top: 30px; color: #888; font-size: 14px;">
          Handmade with love by Pallvi 💖
        </p>
      </div>
    `,
  };
}

module.exports = { sendMail, welcomeEmail, orderConfirmationEmail, statusUpdateEmail };