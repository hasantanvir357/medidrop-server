import mongoose from 'mongoose';

const medicineSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    genericName: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true, index: true },
    severityLevel: {
      type: String,
      enum: ['Low', 'Medium', 'High'],
      default: 'Low',
    },
    manufacturer: { type: String, required: true, trim: true },
    dosageForm: { type: String, default: 'Tablet', trim: true },
    strength: { type: String, default: '', trim: true },
    price: { type: Number, required: true, min: 0 }, // প্রতি পিসের দাম
    stripPrice: { type: Number, default: 0, min: 0 }, // প্রতি স্ট্রিপের দাম (০ হলে পিস দাম × unitsPerStrip ধরা হবে)
    unitsPerStrip: { type: Number, default: 10, min: 1 }, // ১ স্ট্রিপে কয়টি পিস
    stock: { type: Number, required: true, min: 0, default: 0 }, // মোট পিস স্টক
    requiresPrescription: { type: Boolean, default: false },
    description: { type: String, default: '', trim: true },
    vendorId: { type: String, default: 'system', index: true },
    vendorEmail: { type: String, default: '', trim: true },
  },
  { timestamps: true }
);

export default mongoose.model('Medicine', medicineSchema);
