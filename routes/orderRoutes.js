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
  // যেসব মেডিসিনের স্টক কেটে ফেলা হয়েছে — ব্যর্থ হলে ফিরিয়ে দিতে হবে
  const restoreStock = async (decremented) => {
    try {
      await Promise.all(
        decremented.map(({ medicineId, units }) =>
          Medicine.updateOne({ _id: medicineId }, { $inc: { stock: units } })
        )
      );
    } catch (error) {
      console.error("Stock rollback failed:", error.message);
    }
  };

  try {
    const { items, deliveryAddress, paymentMethod = "COD" } = req.body;

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, message: "At least one medicine is required." });
    }
    if (!deliveryAddress || !String(deliveryAddress).trim()) {
      return res.status(400).json({ success: false, message: "Delivery address is required." });
    }

    // প্রতিটি আইটেম unit বা strip হিসেবে আসতে পারে; স্টক সবসময় unit-এ কাটা হয়
    // (একই মেডিসিন একাধিবার এলে units যোগ করে একবারেই ডান পরিমাণ কাটা হয়)
    const lines = [];
    const unitsByMedicine = new Map();
    for (const item of items) {
      if (!item || !mongoose.Types.ObjectId.isValid(item.medicineId)) {
        return res.status(400).json({ success: false, message: "Invalid medicine ID in order." });
      }
      if (item.mode != null && item.mode !== "unit" && item.mode !== "strip") {
        return res.status(400).json({ success: false, message: 'Order mode must be "unit" or "strip".' });
      }

      const mode = item.mode === "strip" ? "strip" : "unit";
      const qty = Math.max(1, Math.floor(Number(item.quantity) || 1));
      const rawUnitsPerStrip = Number(item.unitsPerStrip);
      // strip মোডে unitsPerStrip না দিলে বা অকেজো হলে ডিফল্ট ১০
      const unitsPerStrip =
        mode === "strip"
          ? Number.isFinite(rawUnitsPerStrip) && rawUnitsPerStrip >= 1
            ? Math.floor(rawUnitsPerStrip)
            : 10
          : 1;
      const units = mode === "strip" ? qty * unitsPerStrip : qty;

      const key = String(item.medicineId);
      lines.push({ key, mode, quantity: qty, unitsPerStrip, units });
      unitsByMedicine.set(key, (unitsByMedicine.get(key) || 0) + units);
    }

    const ids = [...unitsByMedicine.keys()].map((id) => new mongoose.Types.ObjectId(id));
    const medicines = await Medicine.find({ _id: { $in: ids } });
    if (medicines.length !== ids.length) {
      const found = new Set(medicines.map((med) => String(med._id)));
      const missing = [...unitsByMedicine.keys()].find((id) => !found.has(id));
      return res.status(404).json({ success: false, message: `Medicine not found (${missing}).` });
    }
    const medicineById = new Map(medicines.map((med) => [String(med._id), med]));

    const normalizedItems = [];
    const stocks = [];
    const decremented = [];
    let calculatedTotal = 0;

    for (const [key, units] of unitsByMedicine) {
      // Atomic check-and-decrement: একসাথে দুই রিকোয়েস্ট নেগেটিভ স্টক বানাতে পারবে না
      const updated = await Medicine.findOneAndUpdate(
        { _id: key, stock: { $gte: units } },
        { $inc: { stock: -units } },
        { returnDocument: "after" }
      );

      if (!updated) {
        await restoreStock(decremented);
        const med = medicineById.get(key);
        const current = await Medicine.findById(key).select("stock name");
        return res.status(400).json({
          success: false,
          message: `Insufficient stock for ${current?.name || med?.name}. Available: ${
            current?.stock ?? 0
          }`,
        });
      }

      decremented.push({ medicineId: key, units });
      calculatedTotal += updated.price * units;
      stocks.push({ medicineId: updated._id, name: updated.name, stock: updated.stock });
    }

    for (const line of lines) {
      const med = medicineById.get(line.key);
      normalizedItems.push({
        medicineId: med._id,
        name: med.name,
        price: med.price,
        quantity: line.quantity,
        mode: line.mode,
        unitsPerStrip: line.unitsPerStrip,
        units: line.units,
      });
    }

    let order;
    try {
      order = await Order.create({
        userId: req.user.id,
        userEmail: req.user.email,
        items: normalizedItems,
        totalAmount: calculatedTotal,
        deliveryAddress: String(deliveryAddress).trim(),
        paymentMethod,
      });
    } catch (error) {
      await restoreStock(decremented);
      throw error;
    }

    return res.status(201).json({ success: true, order, stocks });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

export default router;