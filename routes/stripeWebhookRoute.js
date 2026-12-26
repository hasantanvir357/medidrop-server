import express from 'express';
import Stripe from 'stripe';
import Order from '../models/Order.js';

const router = express.Router();

const stripe = process.env.STRIPE_SECRET_KEY ? new Stripe(process.env.STRIPE_SECRET_KEY) : null;

router.post('/webhook', express.raw({ type: 'application/json' }), async (req, res) => {
  try {
    if (!stripe || !process.env.STRIPE_WEBHOOK_SECRET) {
      return res.status(500).json({
        success: false,
        message: 'Stripe webhook secret সেট করা নেই।',
      });
    }

    const signature = req.headers['stripe-signature'];
    if (!signature) {
      return res.status(400).json({
        success: false,
        message: 'Missing stripe-signature header.',
      });
    }

    const event = stripe.webhooks.constructEvent(req.body, signature, process.env.STRIPE_WEBHOOK_SECRET);

    if (event.type === 'payment_intent.succeeded') {
      const paymentIntent = event.data.object;
      if (paymentIntent?.metadata?.orderId) {
        await Order.findByIdAndUpdate(paymentIntent.metadata.orderId, {
          paymentStatus: 'PAID',
          status: 'confirmed',
        });
      }
    }

    return res.status(200).json({ received: true });
  } catch (error) {
    return res.status(400).json({
      success: false,
      message: error.message || 'Webhook verification failed.',
    });
  }
});

export default router;
