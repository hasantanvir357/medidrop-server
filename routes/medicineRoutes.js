import express from "express";
import Medicine from "../models/Medicine.js";
import { requireAuth, requireRole } from "../middleware/auth.js";

const router = express.Router();
const FREE_MEDICINE_LIMIT = 10;

router.get("/", async (_req, res) => {
  try {
    const medicines = await Medicine.find().sort({ createdAt: -1 });
    return res.status(200).json({ success: true, medicines });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

router.get(
  "/vendor/mine",
  requireAuth,
  requireRole("moderator", "vendor", "admin"),
  async (req, res) => {
    try {
      const filter = req.user.role === "admin" ? {} : { vendorId: req.user.id };
      const medicines = await Medicine.find(filter).sort({ createdAt: -1 });
      const hasSubscription = Boolean(req.user.subscriptionActive);

      return res.status(200).json({
        success: true,
        medicines,
        count: medicines.length,
        freeLimit: FREE_MEDICINE_LIMIT,
        hasSubscription,
      });
    } catch (error) {
      return res.status(500).json({ success: false, message: error.message });
    }
  }
);

router.post(
  "/",
  requireAuth,
  requireRole("moderator", "vendor", "admin"),
  async (req, res) => {
    try {
      const hasSubscription = Boolean(req.user.subscriptionActive);
      if (req.user.role !== "admin" && !hasSubscription) {
        const existingCount = await Medicine.countDocuments({
          vendorId: req.user.id,
        });
        if (existingCount >= FREE_MEDICINE_LIMIT) {
          return res.status(403).json({
            success: false,
            message: `ফ্রি প্ল্যানে সর্বোচ্চ ${FREE_MEDICINE_LIMIT}টি ওষুধ যোগ করা যায়।`,
          });
        }
      }

      const {
        name,
        genericName,
        category,
        manufacturer,
        price,
        stripPrice = 0,
        unitsPerStrip = 10,
        stock = 0,
      } = req.body;

      if (!name || !genericName || !category || !manufacturer || Number(price) <= 0) {
        return res.status(400).json({
          success: false,
          message: "ওষুধের আবশ্যক তথ্য ও সঠিক দাম দিন।",
        });
      }

      const medicine = await Medicine.create({
        vendorId: req.user.id,
        name: String(name).trim(),
        genericName: String(genericName).trim(),
        category: String(category).trim(),
        manufacturer: String(manufacturer).trim(),
        price: Number(price),
        stripPrice: Number(stripPrice) || 0,
        unitsPerStrip: Math.max(1, Number(unitsPerStrip) || 10),
        stock: Math.max(0, Number(stock) || 0),
      });

      return res.status(201).json({ success: true, medicine });
    } catch (error) {
      return res.status(500).json({ success: false, message: error.message });
    }
  }
);

export default router;