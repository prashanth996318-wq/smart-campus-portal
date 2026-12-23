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

module.exports = { apiLimiter, authLimiter };
