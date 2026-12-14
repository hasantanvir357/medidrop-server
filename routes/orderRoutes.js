import Stripe from 'stripe';
import Medicine from '../models/Medicine.js';
import { requireAuth } from '../middleware/auth.js';

const stripe = process.env.STRIPE_SECRET_KEY ? new Stripe(process.env.STRIPE_SECRET_KEY) : null;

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
          message: `${med.name}-এর পর্যাপ্ত স্টক নেই।`,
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
