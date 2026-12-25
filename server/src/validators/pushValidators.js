const { z } = require('zod');

const PRIVATE_IP_OR_INTERNAL_HOST =
  /^(localhost|127\.|0\.0\.0\.0|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[0-1])\.|\[?::1\]?|\[?fe80:|\[?fc00:|\[?fd00:)/i;

const isSafePushEndpoint = (raw) => {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (!host || host.endsWith('.local') || host.endsWith('.internal')) return false;
    if (PRIVATE_IP_OR_INTERNAL_HOST.test(host)) return false;
    if (parsed.username || parsed.password) return false;
    return true;
  } catch {
    return false;
  }
};

const base64UrlRegex = /^[A-Za-z0-9_-]{16,256}={0,2}$/;

const subscribeSchema = {
  body: z.object({
    endpoint: z
      .string()
      .trim()
      .min(16)
      .max(2048)
      .refine(isSafePushEndpoint, 'Push endpoint must be a valid public HTTPS URL'),
    keys: z.object({
      p256dh: z
        .string()
        .trim()
        .regex(base64UrlRegex, 'Invalid p256dh encryption key'),
      auth: z
        .string()
        .trim()
        .regex(base64UrlRegex, 'Invalid auth secret'),
    }),
    deviceLabel: z.string().trim().min(1).max(80).optional(),
  }),
};

const unsubscribeEndpointSchema = {
  body: z.object({
    endpoint: z.string().trim().min(10).max(2048),
  }),
};

const subscriptionIdParamSchema = {
  params: z.object({
    id: z.string().trim().regex(/^[0-9a-fA-F]{24}$/, 'Invalid subscription ID'),
  }),
};

module.exports = {
  isSafePushEndpoint,
  subscribeSchema,
  unsubscribeEndpointSchema,
  subscriptionIdParamSchema,
};
