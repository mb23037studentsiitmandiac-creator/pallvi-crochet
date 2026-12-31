require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const { initDB } = require('./config/db');

const app = express();

// CORS
app.use(cors({
  origin: process.env.FRONTEND_URL || '*',
  credentials: true,
}));
app.use(express.json());

// Serve uploaded product images
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

(async () => {
  try {
    await initDB();

    // API Routes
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

    const PORT = process.env.PORT || 5000;
    app.listen(PORT,'0.0.0.0',  () => {
      console.log(`🚀 Server running on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('❌ Failed to start server:', err);
    process.exit(1);
  }
})();