const mongoose = require('mongoose');

const orderSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  items: [{
    productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product' },
    name:      String,
    price:     Number,
    icon:      String,
    quantity:  Number,
  }],
  subtotal:       { type: Number, required: true },
  deliveryCharge: { type: Number, default: 40 },
  total:          { type: Number, required: true },
  address:        { type: String, required: true },
  phone:          { type: String, required: true },
  coords:         { lat: Number, lng: Number },
  deliveryTime:   { type: String },
  paymentMethod:  { type: String, default: 'COD' },
  paymentStatus:  { type: String, default: 'pending' },
  razorpayOrderId:   { type: String },
  razorpayPaymentId: { type: String },
  orderStatus:    { type: String, default: 'Placed' },
}, { timestamps: true });

module.exports = mongoose.model('Order', orderSchema);