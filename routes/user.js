import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();

/**
 * Example protected routes showing how to use the auth middleware.
 * Replace/extend these with the real medicine, order, and
 * role-management routes.
 */

// Any signed-in user (role: user | moderator | admin)
router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

// Staff only (role: moderator | admin)
router.get(
  '/staff',
  requireAuth,
  requireRole('moderator', 'admin'),
  (req, res) => {
    res.json({ message: 'Staff area', user: req.user });
  }
);

// Admin only (role: admin)
router.get(
  '/admin',
  requireAuth,
  requireRole('admin'),
  (req, res) => {
    res.json({ message: 'Admin area', user: req.user });
  }
);

export default router;
