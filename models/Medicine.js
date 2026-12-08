import mongoose from 'mongoose';

/**
 * Public medicine catalog for MediDrop.
 * Read-only endpoints for now (list/details); writes come later.
 */
const medicineSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    genericName: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true },
    severityLevel: {
      type: String,
      enum: ['Low', 'Medium', 'High'],
      default: 'Low',
    },
    manufacturer: { type: String, required: true, trim: true },
    dosageForm: { type: String, trim: true },
    strength: { type: String, trim: true },
    price: { type: Number, required: true, min: 0 },
    stock: { type: Number, default: 50 },
    requiresPrescription: { type: Boolean, default: false },
    description: { type: String, default: '' },
    image: { type: String, default: '' },
  },
  { timestamps: true }
);

const Medicine = mongoose.model('Medicine', medicineSchema);

export default Medicine;
