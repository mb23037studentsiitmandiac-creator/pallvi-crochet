const Database = require('better-sqlite3');
const fs = require('fs');
const path = require('path');

const DB_PATH = process.env.DB_PATH || './pallvi.db';
let db = null;

function getDB() {
  if (db) return db;
  db = new Database(DB_PATH);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  return db;
}

async function initDB() {
  const database = getDB();
  const schemaPath = path.join(__dirname, '..', 'db', 'schema.sql');
  const schema = fs.readFileSync(schemaPath, 'utf8');
  database.exec(schema);
  migrate(database);
  console.log('✅ SQLite database ready:', DB_PATH);
  return database;
}

function migrate(db) {
  // users.role
  const userCols = db.prepare('PRAGMA table_info(users)').all().map(c => c.name);
  if (!userCols.includes('role')) {
    db.exec(`ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'customer'`);
    console.log('🔧 Migration: added users.role');
  }

  // products.image_url
  const prodCols = db.prepare('PRAGMA table_info(products)').all().map(c => c.name);
  if (!prodCols.includes('image_url')) {
    db.exec(`ALTER TABLE products ADD COLUMN image_url TEXT DEFAULT ''`);
    console.log('🔧 Migration: added products.image_url');
  }

  // order_items.image_url
  const oiCols = db.prepare('PRAGMA table_info(order_items)').all().map(c => c.name);
  if (!oiCols.includes('image_url')) {
    db.exec(`ALTER TABLE order_items ADD COLUMN image_url TEXT`);
    console.log('🔧 Migration: added order_items.image_url');
  }

  // ⭐ NEW: orders tracking columns
  const orderCols = db.prepare('PRAGMA table_info(orders)').all().map(c => c.name);
  if (!orderCols.includes('courier_name')) {
    db.exec(`ALTER TABLE orders ADD COLUMN courier_name TEXT DEFAULT ''`);
    console.log('🔧 Migration: added orders.courier_name');
  }
  if (!orderCols.includes('tracking_number')) {
    db.exec(`ALTER TABLE orders ADD COLUMN tracking_number TEXT DEFAULT ''`);
    console.log('🔧 Migration: added orders.tracking_number');
  }
  if (!orderCols.includes('estimated_delivery')) {
    db.exec(`ALTER TABLE orders ADD COLUMN estimated_delivery TEXT DEFAULT ''`);
    console.log('🔧 Migration: added orders.estimated_delivery');
  }
}

module.exports = { getDB, initDB };