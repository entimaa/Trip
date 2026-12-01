const jwt = require('jsonwebtoken');
const User = require('../models/User');

exports.protect = async (req, res, next) => {
  try {
    const authorization = req.headers.authorization || '';
    const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : null;
    if (!token) return res.status(401).json({ code: 'NO_TOKEN', message: 'Please log in to continue' });

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).select('-password +passwordChangedAt');
    if (!user) return res.status(401).json({ code: 'USER_NOT_FOUND', message: 'User no longer exists' });

    // A password reset/change signs out every session that was opened before it.
    if (user.passwordChangedAt && decoded.iat < Math.floor(user.passwordChangedAt.getTime() / 1000)) {
      return res
        .status(401)
        .json({ code: 'SESSION_EXPIRED', message: 'Your password was changed. Please log in again.' });
    }

    if (user.accountStatus === 'suspended' || user.accountStatus === 'banned') {
      return res
        .status(403)
        .json({ code: 'ACCOUNT_RESTRICTED', message: 'This account is currently restricted. Please contact support.' });
    }

    req.user = user;
    next();
  } catch (_error) {
    res.status(401).json({ code: 'SESSION_EXPIRED', message: 'Your session has expired. Please log in again.' });
  }
};

exports.allowRoles =
  (...roles) =>
  (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ code: 'FORBIDDEN', message: 'You do not have permission for this action' });
    }
    next();
  };
