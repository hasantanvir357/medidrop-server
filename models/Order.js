import mongoose from 'mongoose';

const orderItemSchema = new mongoose.Schema(
  {
    medicineId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Medicine',
      required: true,
    },
    vendorId: { type: String, default: 'system', index: true },
    name: { type: String, required: true, trim: true },
    buyMode: { type: String, enum: ['strip', 'quantity'], default: 'quantity' },
    unitPrice: { type: Number, required: true, min: 0 },
    orderedCount: { type: Number, required: true, min: 1 },
    deductedUnits: { type: Number, required: true, min: 1 },
    lineTotal: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    customerId: { type: String, required: true, index: true },
    customerEmail: { type: String, required: true, trim: true },
    items: {
      type: [orderItemSchema],
      validate: [(v) => Array.isArray(v) && v.length > 0, 'অন্তত একটি ওষুধ থাকতে হবে'],
    },
    totalAmount: { type: Number, required: true, min: 0 },
    platformFee: { type: Number, required: true, min: 0, default: 0 },
    paymentMethod: {
      type: String,
      enum: ['STRIPE', 'COD', 'DUMMY_CARD'],
      default: 'COD',
    },
    paymentStatus: {
      type: String,
      enum: ['UNPAID', 'PAID_TEST', 'PAID'],
      default: 'UNPAID',
    },
    status: {
      type: String,
      enum: ['pending', 'confirmed', 'delivered', 'cancelled'],
      default: 'pending',
      index: true,
    },
    cancelReason: { type: String, default: '', trim: true },
    deliveryAddress: { type: String, required: true, trim: true },
  },
  { timestamps: true }
);

export default mongoose.model('Order', orderSchema);
