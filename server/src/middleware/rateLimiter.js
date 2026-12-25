const rateLimit = require('express-rate-limit');
const { env } = require('../config/env');

const buildLimiterHandler = (message) => (_req, res) => {
  res.status(429).json({
    success: false,
    message,
  });
};

const apiLimiter = rateLimit({
  windowMs: env.rateLimitWindowMs,
  max: env.rateLimitMax,
  standardHeaders: true,
  legacyHeaders: false,
  handler: buildLimiterHandler('Too many API requests from this IP. Please try again later.'),
});

const authLimiter = rateLimit({
  windowMs: env.rateLimitWindowMs,
  max: env.authRateLimitMax,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: false,
  handler: buildLimiterHandler('Too many authentication attempts. Please try again later.'),
});

const aiLimiter = rateLimit({
  windowMs: env.rateLimitWindowMs,
  max: env.aiRateLimitMax,
  standardHeaders: true,
  legacyHeaders: false,
  handler: buildLimiterHandler('Too many Campus AI requests. Please wait a moment and try again.'),
});

const qrScanLimiter = rateLimit({
  windowMs: env.rateLimitWindowMs,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  handler: buildLimiterHandler('Too many QR check-in attempts. Please wait a moment and try again.'),
});

const publicVerifyLimiter = rateLimit({
  windowMs: env.rateLimitWindowMs,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  handler: buildLimiterHandler('Too many verification requests. Please try again later.'),
});

const reportExportLimiter = rateLimit({
  windowMs: env.rateLimitWindowMs,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  handler: buildLimiterHandler('Too many report export requests. Please wait a moment and try again.'),
});

const pushTestLimiter = rateLimit({
  windowMs: env.rateLimitWindowMs,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  handler: buildLimiterHandler('Too many test push requests. Please wait a moment and try again.'),
});

module.exports = {
  apiLimiter,
  authLimiter,
  aiLimiter,
  qrScanLimiter,
  publicVerifyLimiter,
  reportExportLimiter,
  pushTestLimiter,
};
