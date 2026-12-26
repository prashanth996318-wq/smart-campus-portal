const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const parseOrigins = (value) => {
  if (!value) return ['http://localhost:5173'];
  return value
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
};

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction: process.env.NODE_ENV === 'production',
  isTest: process.env.NODE_ENV === 'test',
  port: Number.parseInt(process.env.PORT || '5000', 10),
  mongodbUri: process.env.MONGODB_URI || '',
  mongodbTestUri: (process.env.MONGODB_TEST_URI || '').trim(),
  jwtAccessSecret: process.env.JWT_ACCESS_SECRET || '',
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || '',
  jwtAccessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
  jwtRefreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  bcryptSaltRounds: Math.min(Math.max(Number.parseInt(process.env.BCRYPT_SALT_ROUNDS || '12', 10), 8), 14),
  clientOrigins: parseOrigins(process.env.CLIENT_URL),
  rateLimitWindowMs: Number.parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000', 10),
  rateLimitMax: Number.parseInt(process.env.RATE_LIMIT_MAX || '300', 10),
  authRateLimitMax: Number.parseInt(process.env.AUTH_RATE_LIMIT_MAX || '25', 10),
  aiProvider: (process.env.AI_PROVIDER || 'gemini').trim().toLowerCase(),
  aiApiKey: (process.env.AI_API_KEY || '').trim(),
  aiModel: (process.env.AI_MODEL || 'gemini-2.5-flash').trim(),
  aiTimeoutMs: Number.parseInt(process.env.AI_TIMEOUT_MS || '12000', 10),
  aiRateLimitMax: Number.parseInt(process.env.AI_RATE_LIMIT_MAX || '30', 10),
  webPushEnabled: String(process.env.WEB_PUSH_ENABLED || 'false').toLowerCase() === 'true',
  vapidPublicKey: (process.env.VAPID_PUBLIC_KEY || '').trim(),
  vapidPrivateKey: (process.env.VAPID_PRIVATE_KEY || '').trim(),
  vapidSubject: (process.env.VAPID_SUBJECT || 'mailto:admin@smartcampus.edu').trim(),
};

const validateEnv = ({ requireDb = true } = {}) => {
  const missing = [];

  if (requireDb && !env.mongodbUri) {
    missing.push('MONGODB_URI');
  }
  if (!env.jwtAccessSecret || env.jwtAccessSecret.length < 32) {
    missing.push('JWT_ACCESS_SECRET (must be at least 32 characters)');
  } else if (env.isProduction && env.jwtAccessSecret.includes('replace_with_')) {
    missing.push('JWT_ACCESS_SECRET (must not use placeholder value in production)');
  }
  if (!env.jwtRefreshSecret || env.jwtRefreshSecret.length < 32) {
    missing.push('JWT_REFRESH_SECRET (must be at least 32 characters)');
  } else if (env.isProduction && env.jwtRefreshSecret.includes('replace_with_')) {
    missing.push('JWT_REFRESH_SECRET (must not use placeholder value in production)');
  }

  if (missing.length > 0) {
    throw new Error(
      `Missing or invalid environment variables: ${missing.join(', ')}. Copy server/.env.example to server/.env and fill in the required values.`
    );
  }
};

module.exports = { env, validateEnv };
