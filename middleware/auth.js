import { auth } from '../config/auth.js';

export async function requireAuth(req, res, next) {
  try {
    const session = await auth.api.getSession({
      headers: req.headers,
    });

    if (!session?.user) {
      return res.status(401).json({
        success: false,
        message: 'অনুগ্রহ করে আগে লগইন করুন।',
      });
    }

    req.user = {
      id: session.user.id,
      email: session.user.email,
      name: session.user.name,
      role: session.user.role || 'customer',
    };

    return next();
  } catch {
    return res.status(401).json({
      success: false,
      message: 'সেশন যাচাই করা যায়নি।',
    });
  }
}

export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    const role = req.user?.role || 'customer';
    const normalizedRole = role === 'vendor' ? 'moderator' : role;
    const normalizedAllowed = allowedRoles.map((r) => (r === 'vendor' ? 'moderator' : r));

    if (!normalizedAllowed.includes(normalizedRole) && !allowedRoles.includes(role)) {
      return res.status(403).json({
        success: false,
        message: 'এই অ্যাকশন করার অনুমতি আপনার নেই।',
      });
    }
    return next();
  };
}
