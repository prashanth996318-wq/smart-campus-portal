const { z } = require('zod');

const objectIdRegex = /^[0-9a-fA-F]{24}$/;
const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

const optionalObjectId = z
  .string()
  .trim()
  .regex(objectIdRegex, 'Invalid identifier format')
  .optional()
  .or(z.literal('').transform(() => undefined));

const optionalDateString = z
  .string()
  .trim()
  .regex(isoDateRegex, 'Date must be in YYYY-MM-DD format')
  .optional()
  .or(z.literal('').transform(() => undefined));

const REPORT_TYPES = [
  'overview',
  'attendance',
  'academics',
  'fees',
  'faculty',
  'complaints',
  'credentials',
  'my-progress',
];

const reportQuerySchema = {
  query: z
    .object({
      startDate: optionalDateString,
      endDate: optionalDateString,
      department: optionalObjectId,
      course: optionalObjectId,
      student: optionalObjectId,
      exam: optionalObjectId,
      semester: z
        .coerce.number()
        .int()
        .min(1)
        .max(12)
        .optional()
        .or(z.literal('').transform(() => undefined)),
      academicYear: z.coerce.number().int().min(2000).max(2100).optional(),
      section: z
        .string()
        .trim()
        .max(10)
        .transform((v) => (v ? v.toUpperCase() : undefined))
        .optional(),
      paymentStatus: z
        .enum(['pending', 'partial', 'paid', 'overdue'])
        .optional()
        .or(z.literal('').transform(() => undefined)),
      reportCategory: z
        .string()
        .trim()
        .max(40)
        .optional(),
      search: z.string().trim().max(100).optional(),
      page: z.coerce.number().int().min(1).max(1000).default(1),
      limit: z.coerce.number().int().min(1).max(100).default(15),
      sortBy: z.string().trim().max(40).optional(),
      sortOrder: z.enum(['asc', 'desc']).default('desc'),
      targetPercent: z.coerce.number().min(1).max(100).optional(),
      remainingClasses: z.coerce.number().int().min(0).max(500).optional(),
    })
    .superRefine((val, ctx) => {
      if (val.startDate && val.endDate && val.startDate > val.endDate) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['startDate'],
          message: 'startDate must be less than or equal to endDate',
        });
      }
    }),
};

const exportParamSchema = {
  params: z.object({
    type: z.enum(REPORT_TYPES),
  }),
  query: reportQuerySchema.query,
};

module.exports = {
  REPORT_TYPES,
  reportQuerySchema,
  exportParamSchema,
};
