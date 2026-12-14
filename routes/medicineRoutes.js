import express from 'express';
import mongoose from 'mongoose';
import Medicine from '../models/Medicine.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = express.Router();

const FREE_VENDOR_MEDICINE_LIMIT = 10;

// ক্যাটালগ লিস্ট + সার্চ + ক্যাটাগরি + সিভিয়ারিটি ফিল্টার
router.get('/', async (req, res) => {
  try {
    const { search = '', category = '', severity = '' } = req.query;
    const filter = {};

    if (String(search).trim()) {
      const q = String(search).trim();
      filter.$or = [{ name: { $regex: q, $options: 'i' } }, { genericName: { $regex: q, $options: 'i' } }];
    }

    if (String(category).trim() && category !== 'All') {
      filter.category = String(category).trim();
    }

    if (String(severity).trim() && severity !== 'All') {
      filter.severityLevel = new RegExp(`^${String(severity).trim()}$`, 'i');
    }

    const medicines = await Medicine.find(filter).sort({ createdAt: -1 });
    return res.status(200).json({ success: true, medicines });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

// ভেন্ডর তার নিজের যোগ করা ওষুধ ও লিমিট স্ট্যাটাস দেখবে
router.get('/vendor/mine', requireAuth, requireRole('vendor', 'admin'), async (req, res) => {
  try {
    const medicines = await Medicine.find({ vendorId: req.user.id }).sort({ createdAt: -1 });
    const hasSubscription = Boolean(req.user.subscriptionActive);
    return res.status(200).json({
      success: true,
      count: medicines.length,
      freeLimit: FREE_VENDOR_MEDICINE_LIMIT,
      hasSubscription,
      medicines,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

// সিঙ্গেল মেডিসিন ডিটেইলস
router.get('/:id', async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid medicine ID' });
    }
    const medicine = await Medicine.findById(req.params.id);
    if (!medicine) {
      return res.status(404).json({ success: false, message: 'Medicine not found' });
    }
    return res.status(200).json({ success: true, medicine });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

// ভেন্ডর নতুন ওষুধ যোগ করবে (সর্বোচ্চ ১০টি ফ্রি, এরপর সাবস্ক্রিপশন প্রয়োজন)
router.post('/', requireAuth, requireRole('vendor', 'admin'), async (req, res) => {
  try {
    const currentVendorCount = await Medicine.countDocuments({ vendorId: req.user.id });
    const hasSubscription = Boolean(req.user.subscriptionActive) || req.user.role === 'admin';

    if (!hasSubscription && currentVendorCount >= FREE_VENDOR_MEDICINE_LIMIT) {
      return res.status(403).json({
        success: false,
        code: 'SUBSCRIPTION_REQUIRED',
        message: `আপনি ফ্রি প্ল্যানে সর্বোচ্চ ${FREE_VENDOR_MEDICINE_LIMIT}টি ওষুধ যোগ করতে পারবেন। আরও ওষুধ যোগ করতে সাবস্ক্রিপশন কিনুন।`,
      });
    }

    const {
      name,
      genericName,
      category,
      severityLevel = 'Low',
      manufacturer,
      dosageForm = 'Tablet',
      strength = '',
      price,
      stripPrice = 0,
      unitsPerStrip = 10,
      stock = 0,
      requiresPrescription = false,
      description = '',
    } = req.body;

    if (!name || !genericName || !category || !manufacturer || price === undefined) {
      return res.status(400).json({
        success: false,
        message: 'নাম, জেনেরিক নাম, ক্যাটাগরি, প্রস্তুতকারক এবং পিসের দাম আবশ্যক।',
      });
    }

    const parsedUnitsPerStrip = Math.max(1, Number(unitsPerStrip) || 10);
    const parsedPiecePrice = Math.max(0, Number(price));
    const parsedStripPrice = Number(stripPrice) > 0 ? Number(stripPrice) : parsedPiecePrice * parsedUnitsPerStrip;

    const created = await Medicine.create({
      name: String(name).trim(),
      genericName: String(genericName).trim(),
      category: String(category).trim(),
      severityLevel,
      manufacturer: String(manufacturer).trim(),
      dosageForm: String(dosageForm).trim(),
      strength: String(strength).trim(),
      price: parsedPiecePrice,
      stripPrice: parsedStripPrice,
      unitsPerStrip: parsedUnitsPerStrip,
      stock: Math.max(0, Number(stock) || 0),
      requiresPrescription: Boolean(requiresPrescription),
      description: String(description).trim(),
      vendorId: req.user.id,
      vendorEmail: req.user.email || '',
    });

    return res.status(201).json({ success: true, medicine: created });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

export default router;
