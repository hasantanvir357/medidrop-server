import express from 'express';
import mongoose from 'mongoose';
import Stripe from 'stripe';
import Order from '../models/Order.js';
import Medicine from '../models/Medicine.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = express.Router();
const PLATFORM_COMMISSION_RATE = 0.1;

const stripe = process.env.STRIPE_SECRET_KEY ? new Stripe(process.env.STRIPE_SECRET_KEY) : null;

// Stripe PaymentIntent তৈরি (কার্টের আসল হিসাব অনুযায়ী)
router.post('/create-stripe-intent', requireAuth, async (req, res) => {
  try {
    if (!stripe) {
      return res.status(500).json({
        success: false,
        message: 'STRIPE_SECRET_KEY সেট করা নেই। .env ফাইলে টেস্ট কী যুক্ত করুন।',
      });
    }

    const { items } = req.body;
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'পেমেন্ট শুরু করার আগে কার্টে ওষুধ থাকতে হবে।',
      });
    }

    let totalAmount = 0;
    for (const item of items) {
      if (!mongoose.Types.ObjectId.isValid(item.medicineId)) {
        return res.status(400).json({
          success: false,
          message: 'অবৈধ ওষুধের ID।',
        });
      }

      const med = await Medicine.findById(item.medicineId);
      if (!med) {
        return res.status(404).json({
          success: false,
          message: 'অর্ডার লিস্টের একটি ওষুধ ডাটাবেজে পাওয়া যায়নি।',
        });
      }

      const buyMode = item.buyMode === 'strip' ? 'strip' : 'quantity';
      const orderedCount = Math.max(1, Number(item.quantity) || 1);
      const unitsPerStrip = Math.max(1, Number(med.unitsPerStrip) || 10);
      const deductedUnits = buyMode === 'strip' ? orderedCount * unitsPerStrip : orderedCount;

      if (med.stock < deductedUnits) {
        return res.status(400).json({
          success: false,
          message: `${med.name}-এর পর্যাপ্ত স্টক নেই (প্রয়োজন ${deductedUnits} পিস, আছে ${med.stock} পিস)।`,
        });
      }

      const unitPrice =
        buyMode === 'strip'
          ? Number(med.stripPrice) > 0
            ? Number(med.stripPrice)
            : Number(med.price) * unitsPerStrip
          : Number(med.price);

      totalAmount += unitPrice * orderedCount;
    }

    const paymentIntent = await stripe.paymentIntents.create({
      amount: Math.round(totalAmount * 100),
      currency: 'bdt',
      automatic_payment_methods: { enabled: true },
      metadata: {
        userId: String(req.user.id),
        userEmail: String(req.user.email || ''),
      },
    });

    return res.status(200).json({
      success: true,
      amount: totalAmount,
      clientSecret: paymentIntent.client_secret,
      paymentIntentId: paymentIntent.id,
    });
  } catch (error) {
    return res.status(400).json({
      success: false,
      message: error.message || 'Stripe PaymentIntent তৈরি করা যায়নি।',
    });
  }
});

// কাস্টমারের নিজের অর্ডারগুলো দেখা
router.get('/my', requireAuth, async (req, res) => {
  try {
    const orders = await Order.find({ customerId: req.user.id }).sort({ createdAt: -1 });
    return res.status(200).json({ success: true, orders });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

// ভেন্ডর তার ওষুধের ওপর আসা অর্ডারগুলো দেখবে
router.get('/vendor', requireAuth, requireRole('vendor', 'admin'), async (req, res) => {
  try {
    const query = req.user.role === 'admin' ? {} : { 'items.vendorId': req.user.id };
    const orders = await Order.find(query).sort({ createdAt: -1 });
    return res.status(200).json({ success: true, orders });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

// অ্যাডমিনের লভ্যাংশ ও অর্ডার রিপোর্ট (MongoDB Aggregation)
router.get('/admin/profit-summary', requireAuth, requireRole('admin'), async (_req, res) => {
  try {
    const summary = await Order.aggregate([
      { $match: { status: { $ne: 'cancelled' } } },
      {
        $group: {
          _id: '$paymentMethod',
          orderCount: { $sum: 1 },
          totalRevenue: { $sum: '$totalAmount' },
          totalProfit: { $sum: '$platformFee' },
        },
      },
      { $sort: { totalRevenue: -1 } },
    ]);

    const totals = summary.reduce(
      (acc, row) => {
        acc.totalOrders += row.orderCount;
        acc.totalRevenue += row.totalRevenue;
        acc.totalProfit += row.totalProfit;
        return acc;
      },
      { totalOrders: 0, totalRevenue: 0, totalProfit: 0 }
    );

    return res.status(200).json({ success: true, totals, byPaymentMethod: summary });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

// নতুন অর্ডার তৈরি (STRIPE | COD | DUMMY_CARD) + স্টক মাইনাস
router.post('/', requireAuth, async (req, res) => {
  try {
    const { items, deliveryAddress, paymentMethod = 'COD', paymentIntentId = '', dummyCardLast4 = '' } = req.body;

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, message: 'কার্টে অন্তত একটি ওষুধ থাকতে হবে।' });
    }
    if (!deliveryAddress || !String(deliveryAddress).trim()) {
      return res.status(400).json({ success: false, message: 'ডেলিভারি ঠিকানা আবশ্যক।' });
    }

    const allowedMethods = ['STRIPE', 'COD', 'DUMMY_CARD'];
    const method = allowedMethods.includes(paymentMethod) ? paymentMethod : 'COD';

    if (method === 'STRIPE') {
      if (!stripe) {
        return res.status(500).json({
          success: false,
          message: 'Stripe কনফিগার করা নেই।',
        });
      }
      if (!paymentIntentId) {
        return res.status(400).json({
          success: false,
          message: 'Stripe পেমেন্ট যাচাই করার জন্য paymentIntentId আবশ্যক।',
        });
      }
      const intent = await stripe.paymentIntents.retrieve(String(paymentIntentId));
      if (intent.status !== 'succeeded') {
        return res.status(400).json({
          success: false,
          message: 'Stripe পেমেন্ট এখনো সম্পন্ন হয়নি।',
        });
      }
    }

    const normalizedItems = [];
    const stockUpdates = [];
    let totalAmount = 0;

    for (const item of items) {
      if (!mongoose.Types.ObjectId.isValid(item.medicineId)) {
        return res.status(400).json({ success: false, message: 'অবৈধ ওষুধের ID।' });
      }

      const med = await Medicine.findById(item.medicineId);
      if (!med) {
        return res.status(404).json({ success: false, message: 'ওষুধ পাওয়া যায়নি।' });
      }

      const buyMode = item.buyMode === 'strip' ? 'strip' : 'quantity';
      const orderedCount = Math.max(1, Number(item.quantity) || 1);
      const unitsPerStrip = Math.max(1, Number(med.unitsPerStrip) || 10);
      const deductedUnits = buyMode === 'strip' ? orderedCount * unitsPerStrip : orderedCount;

      const unitPrice =
        buyMode === 'strip'
          ? Number(med.stripPrice) > 0
            ? Number(med.stripPrice)
            : Number(med.price) * unitsPerStrip
          : Number(med.price);

      const updatedMed = await Medicine.findOneAndUpdate(
        { _id: med._id, stock: { $gte: deductedUnits } },
        { $inc: { stock: -deductedUnits } },
        { new: true }
      );

      if (!updatedMed) {
        for (const rollback of stockUpdates) {
          await Medicine.findByIdAndUpdate(rollback.id, {
            $inc: { stock: rollback.units },
          });
        }
        return res.status(400).json({
          success: false,
          message: `${med.name}-এর পর্যাপ্ত স্টক নেই (প্রয়োজন ${deductedUnits} পিস, আছে ${med.stock} পিস)।`,
        });
      }

      stockUpdates.push({ id: med._id, units: deductedUnits });

      const lineTotal = unitPrice * orderedCount;
      totalAmount += lineTotal;

      normalizedItems.push({
        medicineId: med._id,
        vendorId: med.vendorId || 'system',
        name: med.name,
        buyMode,
        unitPrice,
        orderedCount,
        deductedUnits,
        lineTotal,
      });
    }

    const platformFee = Number((totalAmount * PLATFORM_COMMISSION_RATE).toFixed(2));
    const paymentStatus = method === 'COD' ? 'UNPAID' : method === 'DUMMY_CARD' ? 'PAID_TEST' : 'PAID';

    const order = await Order.create({
      customerId: req.user.id,
      customerEmail: req.user.email || '',
      items: normalizedItems,
      totalAmount,
      platformFee,
      paymentMethod: method,
      paymentStatus,
      status: 'confirmed',
      deliveryAddress: String(deliveryAddress).trim(),
      cancelReason: '',
    });

    return res.status(201).json({
      success: true,
      order,
      cardNote:
        method === 'DUMMY_CARD' && dummyCardLast4
          ? `Dummy Card ending in ${String(dummyCardLast4).slice(-4)}`
          : undefined,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

// কাস্টমার কারণবশত নিজের অর্ডার ক্যানসেল করবে + স্টক ফেরত দেবে
router.patch('/:id/cancel', requireAuth, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'অবৈধ অর্ডার ID।' });
    }

    const { cancelReason = '' } = req.body;
    if (!String(cancelReason).trim()) {
      return res.status(400).json({
        success: false,
        message: 'অর্ডার ক্যানসেল করার কারণ লিখুন।',
      });
    }

    const order = await Order.findById(req.params.id);
    if (!order) {
      return res.status(404).json({ success: false, message: 'অর্ডার পাওয়া যায়নি।' });
    }

    if (order.customerId !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'এই অর্ডার ক্যানসেল করার অনুমতি নেই।' });
    }

    if (order.status === 'cancelled' || order.status === 'delivered') {
      return res.status(400).json({
        success: false,
        message: `এই অর্ডার (${order.status}) এখন ক্যানসেল করা যাবে না।`,
      });
    }

    order.status = 'cancelled';
    order.cancelReason = String(cancelReason).trim();
    await order.save();

    for (const item of order.items) {
      await Medicine.findByIdAndUpdate(item.medicineId, {
        $inc: { stock: item.deductedUnits },
      });
    }

    return res.status(200).json({ success: true, order });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

export default router;
