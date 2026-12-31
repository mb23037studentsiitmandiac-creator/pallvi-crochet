const express = require('express');
const { getDB } = require('../config/db');

const router = express.Router();

// GET /api/products?category=Toys&q=bear&sort=low
router.get('/', (req, res) => {
  try {
    const { category, q, sort } = req.query;
    const db = getDB();

    let sql = 'SELECT * FROM products WHERE 1=1';
    const params = [];

    if (category && category !== 'all') {
      sql += ' AND category = ?';
      params.push(category);
    }
    if (q) {
      sql += ' AND name LIKE ?';
      params.push(`%${q}%`);
    }

    if (sort === 'low')       sql += ' ORDER BY price ASC';
    else if (sort === 'high') sql += ' ORDER BY price DESC';
    else                      sql += ' ORDER BY created_at DESC';

    const rows = db.prepare(sql).all(...params);

    // Attach images for each product
    const imgStmt = db.prepare('SELECT url FROM product_images WHERE product_id = ? ORDER BY sort_order');

    const products = rows.map(r => ({
      ...r,
      badges: JSON.parse(r.badges || '[]'),
      images: imgStmt.all(r.id).map(i => i.url),
    }));

    res.json(products);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /api/products/:id
router.get('/:id', (req, res) => {
  try {
    const db = getDB();
    const row = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
    if (!row) return res.status(404).json({ message: 'Product not found' });

    row.badges = JSON.parse(row.badges || '[]');
    row.images = db.prepare('SELECT url FROM product_images WHERE product_id = ? ORDER BY sort_order')
      .all(row.id).map(i => i.url);

    res.json(row);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;