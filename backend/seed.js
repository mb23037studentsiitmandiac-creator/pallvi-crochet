require('dotenv').config();
const bcrypt = require('bcryptjs');
const { initDB, getDB } = require('./config/db');

const ADMIN = {
  name: 'Pallvi',
  email: 'admin@pallvi.com',
  phone: '9999999999',
  password: 'admin123',
  role: 'admin',
};

const PRODUCTS = [
  { name: 'Crochet Sunflower',  category: 'Accessories', color: 'Yellow',      price: 299,  icon: 'fa-sun',         desc: 'Hand-crocheted sunflower that never wilts.',       hours: '2–3 hours', badges: ['Handmade','Eco-Friendly','Gift-Ready'] },
  { name: 'Amigurumi Bear',     category: 'Toys',        color: 'Brown',       price: 649,  icon: 'fa-bear',        desc: 'Soft amigurumi bear made with love.',              hours: '6–8 hours', badges: ['Handmade','Child-Safe','Made to Order'] },
  { name: 'Crochet Tote Bag',   category: 'Bags',        color: 'Beige',       price: 799,  icon: 'fa-shopping-bag',desc: 'Sturdy crochet tote for daily use.',               hours: '8–10 hours',badges: ['Handmade','Durable','Everyday Use'] },
  { name: 'Baby Blanket',       category: 'Home',        color: 'Pastel Blue', price: 1299, icon: 'fa-bed',         desc: 'Ultra-soft baby blanket, gentle on skin.',         hours: '15–20 hours',badges: ['Handmade','Baby-Safe','Organic Yarn'] },
  { name: 'Crochet Keychain',   category: 'Accessories', color: 'Multi',       price: 149,  icon: 'fa-key',         desc: 'Cute mini crochet keychain.',                       hours: '1 hour',    badges: ['Handmade','Pocket-Friendly'] },
  { name: 'Coaster Set (4)',    category: 'Home',        color: 'Cream',       price: 399,  icon: 'fa-mug-hot',     desc: 'Set of 4 handmade coasters.',                       hours: '3–4 hours', badges: ['Handmade','Set of 4','Eco-Friendly'] },
  { name: 'Crochet Bunny',      category: 'Toys',        color: 'White',       price: 549,  icon: 'fa-paw',         desc: 'Fluffy crochet bunny with floppy ears.',           hours: '5–6 hours', badges: ['Handmade','Child-Safe'] },
  { name: 'Crochet Purse',      category: 'Bags',        color: 'Pink',        price: 699,  icon: 'fa-handbag',     desc: 'Elegant crochet purse with a secure clasp.',       hours: '7–8 hours', badges: ['Handmade','Classy','Gift-Ready'] },
  { name: 'Crochet Flower Pot', category: 'Home',        color: 'Green',       price: 449,  icon: 'fa-seedling',    desc: 'Decorative crochet flower pot cover.',             hours: '4–5 hours', badges: ['Handmade','Home Decor'] },
  { name: 'Crochet Hair Clip',  category: 'Accessories', color: 'Red',         price: 129,  icon: 'fa-ribbon',      desc: 'Handmade crochet hair clip.',                       hours: '45 min',    badges: ['Handmade','Cute'] },
];

(async () => {
  try {
    await initDB();
    const db = getDB();

    // --- Admin user ---
    const adminExists = db.prepare('SELECT id FROM users WHERE email = ?').get(ADMIN.email);
    if (!adminExists) {
      const hash = await bcrypt.hash(ADMIN.password, 10);
      db.prepare('INSERT INTO users (name, email, phone, password, role) VALUES (?, ?, ?, ?, ?)')
        .run(ADMIN.name, ADMIN.email, ADMIN.phone, hash, ADMIN.role);
      console.log(`✅ Admin created: ${ADMIN.email} / ${ADMIN.password}`);
    } else {
      console.log('ℹ️  Admin already exists');
    }

    // --- Products ---
    db.prepare('DELETE FROM product_images').run();
    db.prepare('DELETE FROM products').run();
    db.prepare("DELETE FROM sqlite_sequence WHERE name = 'products'").run();

    const insert = db.prepare(`
      INSERT INTO products (name, category, color, price, icon, desc, hours, badges)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const p of PRODUCTS) {
      insert.run(p.name, p.category, p.color, p.price, p.icon, p.desc, p.hours, JSON.stringify(p.badges));
    }

    const count = db.prepare('SELECT COUNT(*) as c FROM products').get().c;
    console.log(`✅ Seeded ${count} products`);
    console.log(`\n📋 Admin login:\n   Email: ${ADMIN.email}\n   Password: ${ADMIN.password}\n`);

    process.exit(0);
  } catch (err) {
    console.error('❌ Seed error:', err.message);
    process.exit(1);
  }
})();