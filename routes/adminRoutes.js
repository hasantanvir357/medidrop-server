import express from 'express';
import mongoose from 'mongoose';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = express.Router();
const ALLOWED_ROLES = ['customer', 'moderator', 'admin'];

function getUsersCollection() {
  const db = mongoose.connection.db;
  if (!db) {
    throw new Error('MongoDB connection is not ready.');
  }
  return db.collection('user');
}

router.get('/users', requireAuth, requireRole('admin'), async (_req, res) => {
  try {
    const users = await getUsersCollection()
      .find({}, { projection: { name: 1, email: 1, role: 1, subscriptionActive: 1 } })
      .sort({ _id: -1 })
      .toArray();

    return res.status(200).json({ success: true, users });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

router.patch('/users/:id/role', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const { role } = req.body;
    if (!ALLOWED_ROLES.includes(role)) {
      return res.status(400).json({
        success: false,
        message: 'অবৈধ রোল।',
      });
    }

    const filter = mongoose.Types.ObjectId.isValid(req.params.id)
      ? { _id: new mongoose.Types.ObjectId(req.params.id) }
      : { _id: req.params.id };

    const result = await getUsersCollection().findOneAndUpdate(filter, { $set: { role } }, { returnDocument: 'after' });

    if (!result) {
      return res.status(404).json({
        success: false,
        message: 'ইউজার পাওয়া যায়নি।',
      });
    }

    return res.status(200).json({ success: true, user: result });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

export default router;
