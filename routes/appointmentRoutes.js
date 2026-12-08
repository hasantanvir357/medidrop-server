import express from "express";
import Appointment from "../models/Appointment.js";
import { requireAuth } from "../middleware/auth.js";

const router = express.Router();

// লগইন করা ইউজারের অ্যাপয়েন্টমেন্ট তালিকা
router.get("/my", requireAuth, async (req, res) => {
  try {
    const appointments = await Appointment.find({ userId: req.user.id }).sort({ createdAt: -1 });
    return res.status(200).json({ success: true, appointments });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

// MongoDB Aggregation Pipeline: স্পেশালিটি অনুযায়ী অ্যাপয়েন্টমেন্ট সামারি
router.get("/summary", requireAuth, async (req, res) => {
  try {
    const summary = await Appointment.aggregate([
      { $match: { userId: req.user.id } },
      {
        $group: {
          _id: "$specialty",
          count: { $sum: 1 },
          totalFees: { $sum: "$fee" },
        },
      },
      { $sort: { count: -1 } },
    ]);

    return res.status(200).json({ success: true, summary });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

// নতুন অ্যাপয়েন্টমেন্ট বুক করা (শুধু লগইন করা ইউজারের জন্য)
router.post("/", requireAuth, async (req, res) => {
  try {
    const { consultantName, specialty, appointmentDate, fee, notes = "" } = req.body;

    if (!consultantName || !specialty || !appointmentDate || fee === undefined) {
      return res.status(400).json({
        success: false,
        message: "Consultant name, specialty, date, and fee are required.",
      });
    }

    const appointment = await Appointment.create({
      userId: req.user.id,
      userEmail: req.user.email,
      consultantName: String(consultantName).trim(),
      specialty: String(specialty).trim(),
      appointmentDate: String(appointmentDate).trim(),
      fee: Number(fee),
      notes: String(notes).trim(),
    });

    return res.status(201).json({ success: true, appointment });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

export default router;