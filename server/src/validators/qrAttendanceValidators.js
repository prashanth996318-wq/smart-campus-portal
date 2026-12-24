const { z } = require('zod');

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

const sessionIdParamSchema = {
  params: z
    .object({
      id: z.string().regex(objectIdRegex, 'Invalid session ID format'),
    })
    .strict(),
};

const createSessionSchema = {
  body: z
    .object({
      course: z.string().regex(objectIdRegex, 'Invalid course ID'),
      date: z.string().min(4).optional(),
      section: z.string().trim().min(1).max(10).optional(),
      sessionLabel: z.string().trim().min(2).max(100).optional(),
      durationMinutes: z.number().int().min(1).max(120).optional(),
      rotationIntervalSeconds: z.number().int().min(10).max(120).optional(),
      allowCodeFallback: z.boolean().optional(),
    })
    .strict(),
};

const scanQrSchema = {
  body: z
    .object({
      qrToken: z.string().trim().min(10).max(1000).optional(),
      sessionCode: z.string().trim().min(4).max(20).optional(),
    })
    .strict()
    .refine((d) => Boolean(d.qrToken || d.sessionCode), {
      message: 'Either qrToken or sessionCode is required.',
    }),
};

module.exports = {
  sessionIdParamSchema,
  createSessionSchema,
  scanQrSchema,
};
