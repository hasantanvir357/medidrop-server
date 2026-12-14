import express from 'express';
import mongoose from 'mongoose';
import Appointment from '../models/Appointment.js';
import { requireAuth } from '../middleware/auth.js';

const router = express.Router();

// কাস্টমারের নিজের অ্যাপয়েন্টমেন্টগুলো দেখা
router.get('/my', requireAuth, async (req, res) => {
  try {
    const appointments = await Appointment.find({ customerId: req.user.id }).sort({
      createdAt: -1,
    });
    return res.status(200).json({ success: true, appointments });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

// নতুন অ্যাপয়েন্টমেন্ট বুক করা (শুধু লগইন করা ইউজারের জন্য)
router.post('/', requireAuth, async (req, res) => {
  try {
    const { consultantName, specialty, appointmentDate, fee, notes = '' } = req.body;

    if (!consultantName || !specialty || !appointmentDate || fee === undefined) {
      return res.status(400).json({
        success: false,
        message: 'ডাক্তারের নাম, স্পেশালিটি, তারিখ এবং ফি আবশ্যক।',
      });
    }

    const appointment = await Appointment.create({
      customerId: req.user.id,
      customerEmail: req.user.email || '',
      consultantName: String(consultantName).trim(),
      specialty: String(specialty).trim(),
      appointmentDate: String(appointmentDate).trim(),
      fee: Number(fee),
      notes: String(notes).trim(),
      status: 'booked',
    });

    return res.status(201).json({ success: true, appointment });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

router.patch('/:id/cancel', requireAuth, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'অবৈধ অ্যাপয়েন্টমেন্ট ID।' });
    }

    const { cancelReason = '' } = req.body;
    if (!String(cancelReason).trim()) {
      return res.status(400).json({
        success: false,
        message: 'অ্যাপয়েন্টমেন্ট ক্যানসেল করার কারণ লিখুন।',
      });
    }

    const appointment = await Appointment.findById(req.params.id);
    if (!appointment) {
      return res.status(404).json({ success: false, message: 'অ্যাপয়েন্টমেন্ট পাওয়া যায়নি।' });
    }

    if (appointment.customerId !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'এই অ্যাপয়েন্টমেন্ট ক্যানসেল করার অনুমতি নেই।',
      });
    }

    appointment.status = 'cancelled';
    appointment.cancelReason = String(cancelReason).trim();
    await appointment.save();

    return res.status(200).json({ success: true, appointment });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

export default router;
