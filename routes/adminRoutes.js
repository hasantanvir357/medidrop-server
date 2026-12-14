import express from 'express';
import { ObjectId } from 'mongodb';
import mongoose from 'mongoose';
import { requireAuth, requireRole, normalizeRole } from '../middleware/auth.js';

const router = express.Router();

// সব ইউজার দেখা (admin only)
router.get('/users', requireAuth, requireRole('admin'), async (_req, res) => {
  try {
    const db = mongoose.connection.db;
    const users = await db
      .collection('user')
      .find({}, { projection: { name: 1, email: 1, role: 1, subscriptionActive: 1, createdAt: 1 } })
      .sort({ createdAt: -1 })
      .toArray();

    return res.status(200).json({ success: true, users });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

// ইউজারের রোল প্রোমোট বা ডিমোট করা (admin <-> vendor <-> customer)
router.patch('/users/:id/role', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const { role, subscriptionActive } = req.body;
    const nextRole = normalizeRole(role);

    if (!['admin', 'vendor', 'customer'].includes(role)) {
      return res.status(400).json({
        success: false,
        message: 'রোল অবশ্যই admin, vendor অথবা customer হতে হবে।',
      });
    }

    const db = mongoose.connection.db;
    const filter = ObjectId.isValid(req.params.id) ? { _id: new ObjectId(req.params.id) } : { id: req.params.id };

    const updateFields = { role: nextRole };
    if (typeof subscriptionActive === 'boolean') {
      updateFields.subscriptionActive = subscriptionActive;
    }

    const result = await db
      .collection('user')
      .findOneAndUpdate(
        filter,
        { $set: updateFields },
        { returnDocument: 'after', projection: { name: 1, email: 1, role: 1, subscriptionActive: 1 } }
      );

    if (!result) {
      return res.status(404).json({ success: false, message: 'ইউজার পাওয়া যায়নি।' });
    }

    return res.status(200).json({ success: true, user: result });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

export default router;
