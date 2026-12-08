import express from "express";
import mongoose from "mongoose";
import Order from "../models/Order.js";
import Medicine from "../models/Medicine.js";
import { requireAuth } from "../middleware/auth.js";

const router = express.Router();

// লগইন করা ইউজারের নিজের অর্ডারগুলো দেখা
router.get("/my", requireAuth, async (req, res) => {
  try {
    const orders = await Order.find({ userId: req.user.id }).sort({ createdAt: -1 });
    return res.status(200).json({ success: true, orders });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

// MongoDB Aggregation Pipeline: ইউজারের অর্ডার স্ট্যাটাস ও খরচের সামারি
router.get("/summary", requireAuth, async (req, res) => {
  try {
    const summary = await Order.aggregate([
      { $match: { userId: req.user.id } },
      {
        $group: {
          _id: "$status",
          totalOrders: { $sum: 1 },
          totalSpent: { $sum: "$totalAmount" },
        },
      },
      { $sort: { totalOrders: -1 } },
    ]);

    return res.status(200).json({ success: true, summary });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

// নতুন মেডিসিন অর্ডার তৈরি (শুধু লগইন করা ইউজারের জন্য)
router.post("/", requireAuth, async (req, res) => {
  try {
    const { items, deliveryAddress, paymentMethod = "COD" } = req.body;

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, message: "At least one medicine is required." });
    }
    if (!deliveryAddress || !String(deliveryAddress).trim()) {
      return res.status(400).json({ success: false, message: "Delivery address is required." });
    }

    const normalizedItems = [];
    let calculatedTotal = 0;

    for (const item of items) {
      if (!mongoose.Types.ObjectId.isValid(item.medicineId)) {
        return res.status(400).json({ success: false, message: "Invalid medicine ID in order." });
      }

      const med = await Medicine.findById(item.medicineId);
      if (!med) {
        return res.status(404).json({ success: false, message: "Medicine not found." });
      }

      const qty = Math.max(1, Number(item.quantity) || 1);
      if (med.stock < qty) {
        return res.status(400).json({
          success: false,
          message: `Insufficient stock for ${med.name}. Available: ${med.stock}`,
        });
      }

      med.stock -= qty;
      await med.save();

      calculatedTotal += med.price * qty;
      normalizedItems.push({
        medicineId: med._id,
        name: med.name,
        price: med.price,
        quantity: qty,
      });
    }

    const order = await Order.create({
      userId: req.user.id,
      userEmail: req.user.email,
      items: normalizedItems,
      totalAmount: calculatedTotal,
      deliveryAddress: String(deliveryAddress).trim(),
      paymentMethod,
    });

    return res.status(201).json({ success: true, order });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

export default router;