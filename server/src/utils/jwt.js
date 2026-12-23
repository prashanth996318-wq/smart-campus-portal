const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { env } = require('../config/env');

const REFRESH_COOKIE_NAME = 'sc_refresh_token';

const signAccessToken = (user) =>
  jwt.sign(
    {
      sub: String(user._id),
      role: user.role,
      type: 'access',
    },
    env.jwtAccessSecret,
    {
      expiresIn: env.jwtAccessExpiresIn,
      issuer: 'smart-campus-api',
      audience: 'smart-campus-client',
    }
  );

const signRefreshToken = (user) =>
  jwt.sign(
    {
      sub: String(user._id),
      jti: crypto.randomUUID(),
      type: 'refresh',
    },
    env.jwtRefreshSecret,
    {
      expiresIn: env.jwtRefreshExpiresIn,
      issuer: 'smart-campus-api',
      audience: 'smart-campus-client',
    }
  );

const verifyAccessToken = (token) =>
  jwt.verify(token, env.jwtAccessSecret, {
    issuer: 'smart-campus-api',
    audience: 'smart-campus-client',
  });

const verifyRefreshToken = (token) =>
  jwt.verify(token, env.jwtRefreshSecret, {
    issuer: 'smart-campus-api',
    audience: 'smart-campus-client',
  });

const hashToken = (token) =>
  crypto.createHash('sha256').update(String(token)).digest('hex');

const safeCompareHash = (storedHash, candidateHash) => {
  if (!storedHash || !candidateHash) return false;
  const a = Buffer.from(String(storedHash), 'utf8');
  const b = Buffer.from(String(candidateHash), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
};

const parseDurationToMs = (value, fallbackMs = 7 * 24 * 60 * 60 * 1000) => {
  const match = /^(\d+)([smhd])$/.exec(String(value || '').trim());
  if (!match) return fallbackMs;
  const amount = Number.parseInt(match[1], 10);
  const unitMs = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };
  return amount * unitMs[match[2]];
};

const getRefreshCookieOptions = () => ({
  httpOnly: true,
  secure: env.isProduction,
  sameSite: env.isProduction ? 'none' : 'lax',
  path: '/api/v1/auth',
  maxAge: parseDurationToMs(env.jwtRefreshExpiresIn),
});

const getClearRefreshCookieOptions = () => ({
  httpOnly: true,
  secure: env.isProduction,
  sameSite: env.isProduction ? 'none' : 'lax',
  path: '/api/v1/auth',
});

module.exports = {
  REFRESH_COOKIE_NAME,
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
  hashToken,
  safeCompareHash,
  getRefreshCookieOptions,
  getClearRefreshCookieOptions,
};
