import { fromNodeHeaders } from 'better-auth/node';
import { auth } from '../config/auth.js';

/**
 * Authentication & role middleware for MediDrop routes.
 *
 * Usage (Express 5, ES Modules):
 *   import { requireAuth, requireRole } from '../middleware/auth.js';
 *
 *   router.get('/orders', requireAuth, requireRole('user', 'moderator', 'admin'), handler);
 *   router.post('/roles', requireAuth, requireRole('admin'), handler);
 *
 * On success the handlers receive:
 *   req.user    → Better Auth user (id, email, name, role, ...)
 *   req.session → Better Auth session
 */

/**
 * Requires a valid Better Auth session (cookie-based).
 * Attaches `req.user` and `req.session`, or responds 401.
 */
export const requireAuth = async (req, res, next) => {
  try {
    const session = await auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
    });

    if (!session) {
      return res.status(401).json({ message: 'Authentication required' });
    }

    req.session = session.session;
    req.user = session.user;
    return next();
  } catch (error) {
    console.error('requireAuth error:', error.message);
    return res.status(401).json({ message: 'Authentication required' });
  }
};

/**
 * Requires one of the given roles. Must run after `requireAuth`.
 * Multi-role users (comma-separated, e.g. "user,moderator") are supported.
 *
 * @param {...('user'|'moderator'|'admin')} roles - allowed roles
 */
export const requireRole = (...roles) => (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ message: 'Authentication required' });
  }

  const userRoles = String(req.user.role || 'user')
    .split(',')
    .map((role) => role.trim());

  const allowed = roles.some((role) => userRoles.includes(role));

  if (!allowed) {
    return res.status(403).json({ message: 'Insufficient permissions' });
  }

  return next();
};
