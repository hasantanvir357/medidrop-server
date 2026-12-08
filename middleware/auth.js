import { fromNodeHeaders } from 'better-auth/node';
import { auth } from '../config/auth.js';

export async function requireAuth(req, res, next) {
  try {
    const session = await auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
    });

    if (!session || !session.user) {
      return res.status(401).json({
        success: false,
        message: 'Please sign in first to place an order or book an appointment.',
      });
    }

    req.user = session.user;
    req.session = session.session;
    return next();
  } catch {
    return res.status(401).json({
      success: false,
      message: 'Session expired or invalid. Please sign in again.',
    });
  }
}

export function requireRole(...roles) {
  return (req, res, next) => {
    const userRole = req.user?.role || 'user';
    if (!roles.includes(userRole)) {
      return res.status(403).json({
        success: false,
        message: 'Access denied for your current role.',
      });
    }
    return next();
  };
}
