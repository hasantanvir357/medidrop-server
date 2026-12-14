import mongoose from 'mongoose';

const appointmentSchema = new mongoose.Schema(
  {
    customerId: { type: String, required: true, index: true },
    customerEmail: { type: String, required: true, trim: true },
    consultantName: { type: String, required: true, trim: true },
    specialty: { type: String, required: true, trim: true },
    appointmentDate: { type: String, required: true, trim: true },
    fee: { type: Number, required: true, min: 0 },
    notes: { type: String, default: '', trim: true },
    status: {
      type: String,
      enum: ['booked', 'completed', 'cancelled'],
      default: 'booked',
      index: true,
    },
    cancelReason: { type: String, default: '', trim: true },
  },
  { timestamps: true }
);

export default mongoose.model('Appointment', appointmentSchema);
