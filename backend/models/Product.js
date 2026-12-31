const mongoose = require('mongoose');

const productSchema = new mongoose.Schema({
  name:     { type: String, required: true, trim: true },
  category: { type: String, required: true },
  color:    { type: String, default: '' },
  price:    { type: Number, required: true, min: 0 },
  icon:     { type: String, default: 'fa-crochet' },
  desc:     { type: String, default: '' },
  stock:    { type: Number, default: 10, min: 0 },
  hours:    { type: String, default: '' },
  badges:   { type: [String], default: ['Handmade'] },
}, { timestamps: true });

module.exports = mongoose.model('Product', productSchema);