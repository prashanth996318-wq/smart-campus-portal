const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { verifyAccessToken } = require('../utils/jwt');
const User = require('../models/User');

const extractBearerToken = (req) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice(7).trim();
  return token || null;
};

const protect = asyncHandler(async (req, _res, next) => {
  const token = extractBearerToken(req);
  if (!token) {
    throw ApiError.unauthorized('Access token missing. Please sign in.');
  }

  let payload;
  try {
    payload = verifyAccessToken(token);
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      throw ApiError.unauthorized('Access token expired. Please refresh your session.');
    }
    throw ApiError.unauthorized('Invalid access token.');
  }

  if (payload.type !== 'access' || !payload.sub) {
    throw ApiError.unauthorized('Invalid access token payload.');
  }

  const user = await User.findById(payload.sub);
  if (!user) {
    throw ApiError.unauthorized('Account associated with this token no longer exists.');
  }
  if (!user.isActive) {
    throw ApiError.forbidden('Your account has been suspended. Contact an administrator.');
  }

  req.user = user;
  req.userRole = user.role;
  next();
});

const optionalAuth = asyncHandler(async (req, _res, next) => {
  const token = extractBearerToken(req);
  if (!token) {
    return next();
  }
  try {
    const payload = verifyAccessToken(token);
    if (payload.type === 'access' && payload.sub) {
      const user = await User.findById(payload.sub);
      if (user && user.isActive) {
        req.user = user;
        req.userRole = user.role;
      }
    }
  } catch (_err) {
    // Intentionally ignore invalid tokens on optional-auth routes
  }
  return next();
});

module.exports = { protect, optionalAuth, extractBearerToken };
