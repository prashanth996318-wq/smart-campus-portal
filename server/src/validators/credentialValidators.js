const { z } = require('zod');

const objectIdRegex = /^[0-9a-fA-F]{24}$/;
const verificationIdRegex = /^[a-fA-F0-9]{24,64}$/;

const idParamSchema = {
  params: z.object({ id: z.string().regex(objectIdRegex, 'Invalid ID format') }).strict(),
};

const verifyParamSchema = {
  params: z
    .object({
      verificationId: z
        .string()
        .regex(verificationIdRegex, 'Invalid verification identifier format'),
    })
    .strict(),
};

const issueDigitalIdSchema = {
  body: z
    .object({
      student: z.string().regex(objectIdRegex, 'Invalid student user ID'),
      programme: z.string().trim().min(2).max(80).optional(),
      academicYear: z.string().trim().min(4).max(30).optional(),
      institutionName: z.string().trim().min(3).max(120).optional(),
      expiresAt: z.string().min(4).optional(),
    })
    .strict(),
};

const revokeSchema = {
  params: z.object({ id: z.string().regex(objectIdRegex, 'Invalid ID format') }).strict(),
  body: z
    .object({
      reason: z.string().trim().min(3).max(300),
    })
    .strict(),
};

const createCertificateRequestSchema = {
  body: z
    .object({
      category: z.enum([
        'bonafide',
        'participation',
        'achievement',
        'course_completion',
        'internship',
        'custom',
      ]),
      title: z.string().trim().min(3).max(160),
      purpose: z.string().trim().min(5).max(500),
      achievementDetails: z.string().trim().max(600).optional(),
      template: z.string().regex(objectIdRegex).optional().nullable(),
    })
    .strict(),
};

const facultyRecommendSchema = {
  body: z
    .object({
      student: z.string().regex(objectIdRegex, 'Invalid student user ID'),
      category: z.enum([
        'bonafide',
        'participation',
        'achievement',
        'course_completion',
        'internship',
        'custom',
      ]),
      title: z.string().trim().min(3).max(160),
      purpose: z.string().trim().min(5).max(500),
      achievementDetails: z.string().trim().min(5).max(600),
    })
    .strict(),
};

const reviewCertificateRequestSchema = {
  params: z.object({ id: z.string().regex(objectIdRegex, 'Invalid request ID') }).strict(),
  body: z
    .object({
      status: z.enum(['under_review', 'approved', 'rejected']),
      rejectionReason: z.string().trim().max(400).optional(),
    })
    .strict(),
};

const issueCertificateSchema = {
  params: z.object({ id: z.string().regex(objectIdRegex, 'Invalid request ID') }).strict(),
  body: z
    .object({
      institutionName: z.string().trim().min(3).max(120).optional(),
      description: z.string().trim().min(5).max(600).optional(),
      signatoryName: z.string().trim().max(100).optional(),
      signatoryTitle: z.string().trim().max(100).optional(),
      expiresAt: z.string().min(4).nullable().optional(),
    })
    .strict(),
};

const createTemplateSchema = {
  body: z
    .object({
      name: z.string().trim().min(2).max(100),
      category: z.enum([
        'bonafide',
        'participation',
        'achievement',
        'course_completion',
        'internship',
        'custom',
      ]),
      title: z.string().trim().min(3).max(160),
      institutionName: z.string().trim().min(3).max(120).optional(),
      bodyTemplate: z.string().trim().min(10).max(800),
      signatoryName: z.string().trim().max(100).optional(),
      signatoryTitle: z.string().trim().max(100).optional(),
    })
    .strict(),
};

module.exports = {
  idParamSchema,
  verifyParamSchema,
  issueDigitalIdSchema,
  revokeSchema,
  createCertificateRequestSchema,
  facultyRecommendSchema,
  reviewCertificateRequestSchema,
  issueCertificateSchema,
  createTemplateSchema,
};
