require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const { initDB, getDB } = require('./config/db');

const app = express();

// ---------- MIDDLEWARE ----------
app.use(cors({
  origin: process.env.FRONTEND_URL || '*',
  credentials: true,
}));
app.use(express.json());

// Serve uploaded product images
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Serve frontend static files (optional — helps if you ever serve frontend from backend)
const FRONTEND_DIR = path.join(__dirname, '..', 'frontend');
app.use(express.static(FRONTEND_DIR));

// ---------- START SERVER ----------
(async () => {
  try {
    // 1. Initialize SQLite DB + run migrations
    await initDB();

    // 2. Auto-seed on Render Free tier (empty DB → insert admin + products)
    try {
      const db = getDB();
      const userCount = db.prepare('SELECT COUNT(*) as c FROM users').get().c;
      const productCount = db.prepare('SELECT COUNT(*) as c FROM products').get().c;

      if (userCount === 0 && productCount === 0) {
        console.log('🌱 Empty database detected — running seed...');

        const bcrypt = require('bcryptjs');

        // Admin user
        const adminEmail = 'admin@pallvi.com';
        const adminPass = 'admin123';
        const hash = await bcrypt.hash(adminPass, 10);

        const adminExists = db.prepare('SELECT id FROM users WHERE email = ?').get(adminEmail);
        if (!adminExists) {
          db.prepare(
            'INSERT INTO users (name, email, phone, password, role) VALUES (?, ?, ?, ?, ?)'
          ).run('Pallvi', adminEmail, '9999999999', hash, 'admin');
          console.log(`✅ Admin created: ${adminEmail} / ${adminPass}`);
        }

        // Products
        const PRODUCTS = [
          ['Crochet Sunflower',  'Accessories', 'Yellow',      299,  'fa-sun',         'Hand-crocheted sunflower that never wilts.',            '2–3 hours', '["Handmade","Eco-Friendly","Gift-Ready"]'],
          ['Amigurumi Bear',     'Toys',        'Brown',       649,  'fa-bear',        'Soft amigurumi bear made with love.',                   '6–8 hours', '["Handmade","Child-Safe","Made to Order"]'],
          ['Crochet Tote Bag',   'Bags',        'Beige',       799,  'fa-shopping-bag','Sturdy crochet tote for daily use.',                    '8–10 hours','["Handmade","Durable","Everyday Use"]'],
          ['Baby Blanket',       'Home',        'Pastel Blue', 1299, 'fa-bed',         'Ultra-soft baby blanket, gentle on skin.',              '15–20 hours','["Handmade","Baby-Safe","Organic Yarn"]'],
          ['Crochet Keychain',   'Accessories', 'Multi',       149,  'fa-key',         'Cute mini crochet keychain.',                            '1 hour',    '["Handmade","Pocket-Friendly"]'],
          ['Coaster Set (4)',    'Home',        'Cream',       399,  'fa-mug-hot',     'Set of 4 handmade coasters.',                            '3–4 hours', '["Handmade","Set of 4","Eco-Friendly"]'],
          ['Crochet Bunny',      'Toys',        'White',       549,  'fa-paw',         'Fluffy crochet bunny with floppy ears.',                 '5–6 hours', '["Handmade","Child-Safe"]'],
          ['Crochet Purse',      'Bags',        'Pink',        699,  'fa-handbag',     'Elegant crochet purse with a secure clasp.',             '7–8 hours', '["Handmade","Classy","Gift-Ready"]'],
          ['Crochet Flower Pot', 'Home',        'Green',       449,  'fa-seedling',    'Decorative crochet flower pot cover.',                   '4–5 hours', '["Handmade","Home Decor"]'],
          ['Crochet Hair Clip',  'Accessories', 'Red',         129,  'fa-ribbon',      'Handmade crochet hair clip.',                            '45 min',    '["Handmade","Cute"]'],
        ];

        const insertProduct = db.prepare(`
          INSERT INTO products (name, category, color, price, icon, desc, hours, badges)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `);

        for (const p of PRODUCTS) {
          insertProduct.run(p[0], p[1], p[2], p[3], p[4], p[5], p[6], p[7]);
        }

        console.log(`✅ Seeded ${PRODUCTS.length} products`);
      } else {
        console.log(`ℹ️  Database already has data (${userCount} users, ${productCount} products) — skipping seed`);
      }
    } catch (seedErr) {
      console.error('⚠️  Auto-seed skipped:', seedErr.message);
    }

    // 3. API ROUTES
    app.use('/api/auth', require('./routes/auth'));
    app.use('/api/products', require('./routes/products'));
    app.use('/api/cart', require('./routes/cart'));
    app.use('/api/orders', require('./routes/orders'));
    app.use('/api/payment', require('./routes/payment'));
    app.use('/api/admin', require('./routes/admin'));

    // Health check
    app.get('/', (req, res) => {
      res.json({
        status: 'Pallvi Crochet API (SQLite) is running 🧶',
        database: 'SQLite',
        timestamp: new Date().toISOString(),
      });
    });

    // API 404 fallback
    app.use('/api', (req, res) => {
      res.status(404).json({ message: `API route not found: ${req.method} ${req.originalUrl}` });
    });

    // Global error handler
    app.use((err, req, res, next) => {
      console.error('❌ Server error:', err);
      if (err.message && err.message.toLowerCase().includes('image')) {
        return res.status(400).json({ message: err.message });
      }
      res.status(500).json({ message: 'Server error' });
    });

    // 4. LISTEN — bind to 0.0.0.0 for Render
    const PORT = process.env.PORT || 5000;
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`🚀 Server running on http://localhost:${PORT}`);
    });

  } catch (err) {
    console.error('❌ Failed to start server:', err);
    process.exit(1);
  }
})();