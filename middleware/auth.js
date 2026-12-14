import { fromNodeHeaders } from 'better-auth/node';
import { auth } from '../config/auth.js';

export function normalizeRole(role) {
  if (role === 'admin') return 'admin';
  if (role === 'vendor' || role === 'moderator') return 'vendor';
  return 'customer';
}

export async function requireAuth(req, res, next) {
  try {
    const session = await auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
    });

    if (!session || !session.user) {
      return res.status(401).json({
        success: false,
        message: 'অনুগ্রহপূর্বক লগইন করুন।',
      });
    }

    req.user = {
      ...session.user,
      role: normalizeRole(session.user.role),
    };
    req.session = session.session;
    return next();
  } catch {
    return res.status(401).json({
      success: false,
      message: 'সেশন মেয়াদোত্তীর্ণ বা অবৈধ। আবার লগইন করুন।',
    });
  }
}

export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    const currentRole = normalizeRole(req.user?.role);
    if (!allowedRoles.includes(currentRole)) {
      return res.status(403).json({
        success: false,
        message: 'এই কাজের জন্য আপনার প্রয়োজনীয় রোল অনুমোদন নেই।',
      });
    }
    return next();
  };
}
