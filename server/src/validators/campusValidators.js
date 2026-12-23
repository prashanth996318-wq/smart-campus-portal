const { z } = require('zod');

const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid identifier format');
const timeSchema = z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Time must be in HH:mm 24-hour format');
const dateSchema = z
  .string()
  .refine((val) => !Number.isNaN(new Date(val).getTime()), 'Please provide a valid date');

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password cannot exceed 72 characters')
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
  .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
  .regex(/\d/, 'Password must contain at least one number');

const booleanQuerySchema = z
  .enum(['true', 'false'])
  .transform((val) => val === 'true')
  .optional();

// 1. Fees
const feeCategorySchema = z.enum(['tuition', 'hostel', 'exam', 'library', 'transport', 'other']);
const feeStatusSchema = z.enum(['pending', 'partial', 'paid', 'overdue']);
const paymentMethodSchema = z.enum(['upi', 'card', 'bank_transfer', 'cash', 'cheque', 'online']);

const createFeeSchema = {
  body: z
    .object({
      student: objectIdSchema,
      title: z.string().trim().min(2).max(140),
      category: feeCategorySchema.optional(),
      semester: z.coerce.number().int().min(1).max(12),
      totalAmount: z.coerce.number().min(1, 'Total amount must be at least 1'),
      paidAmount: z.coerce.number().min(0).optional(),
      dueDate: dateSchema,
      remarks: z.string().trim().max(400).optional(),
      paymentMethod: paymentMethodSchema.optional(),
      referenceId: z.string().trim().max(80).optional(),
    })
    .strict()
    .refine(
      (d) => d.paidAmount === undefined || d.paidAmount <= d.totalAmount,
      { message: 'Paid amount cannot exceed total amount', path: ['paidAmount'] }
    ),
};

const updateFeeSchema = {
  params: z.object({ id: objectIdSchema }),
  body: z
    .object({
      title: z.string().trim().min(2).max(140).optional(),
      category: feeCategorySchema.optional(),
      semester: z.coerce.number().int().min(1).max(12).optional(),
      totalAmount: z.coerce.number().min(1).optional(),
      dueDate: dateSchema.optional(),
      remarks: z.string().trim().max(400).optional(),
    })
    .strict()
    .refine((d) => Object.keys(d).length > 0, 'At least one field must be provided'),
};

const recordFeePaymentSchema = {
  params: z.object({ id: objectIdSchema }),
  body: z
    .object({
      amount: z.coerce.number().positive('Payment amount must be greater than zero'),
      method: paymentMethodSchema.default('online'),
      referenceId: z.string().trim().max(80).optional(),
      note: z.string().trim().max(240).optional(),
      paidAt: dateSchema.optional(),
    })
    .strict(),
};

const listFeeQuerySchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    sort: z.string().optional(),
    search: z.string().optional(),
    student: objectIdSchema.optional(),
    category: feeCategorySchema.optional(),
    status: feeStatusSchema.optional(),
    semester: z.coerce.number().int().min(1).max(12).optional(),
  }),
};

// 2. Notices
const noticeCategorySchema = z.enum(['academic', 'exam', 'event', 'fee', 'general', 'urgent']);
const noticePrioritySchema = z.enum(['low', 'normal', 'high', 'urgent']);
const roleEnumSchema = z.enum(['admin', 'faculty', 'student']);

const createNoticeSchema = {
  body: z
    .object({
      title: z.string().trim().min(2).max(160),
      description: z.string().trim().min(5).max(3000),
      category: noticeCategorySchema.optional(),
      priority: noticePrioritySchema.optional(),
      targetRoles: z.array(roleEnumSchema).min(1).max(3).optional(),
      department: objectIdSchema.nullable().optional(),
      isPinned: z.boolean().optional(),
      isPublished: z.boolean().optional(),
      publishedAt: dateSchema.nullable().optional(),
      expiresAt: dateSchema.nullable().optional(),
    })
    .strict(),
};

const updateNoticeSchema = {
  params: z.object({ id: objectIdSchema }),
  body: z
    .object({
      title: z.string().trim().min(2).max(160).optional(),
      description: z.string().trim().min(5).max(3000).optional(),
      category: noticeCategorySchema.optional(),
      priority: noticePrioritySchema.optional(),
      targetRoles: z.array(roleEnumSchema).min(1).max(3).optional(),
      department: objectIdSchema.nullable().optional(),
      isPinned: z.boolean().optional(),
      isPublished: z.boolean().optional(),
      publishedAt: dateSchema.nullable().optional(),
      expiresAt: dateSchema.nullable().optional(),
    })
    .strict()
    .refine((d) => Object.keys(d).length > 0, 'At least one field must be provided'),
};

const listNoticeQuerySchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    sort: z.string().optional(),
    search: z.string().optional(),
    category: noticeCategorySchema.optional(),
    priority: noticePrioritySchema.optional(),
    isPublished: booleanQuerySchema,
    startDate: dateSchema.optional(),
    endDate: dateSchema.optional(),
    includeExpired: booleanQuerySchema,
  }),
};

// 3. Events
const eventCategorySchema = z.enum([
  'academic',
  'cultural',
  'sports',
  'workshop',
  'seminar',
  'hackathon',
  'other',
]);
const eventStatusSchema = z.enum(['draft', 'published', 'completed', 'cancelled']);

const createEventSchema = {
  body: z
    .object({
      title: z.string().trim().min(2).max(160),
      description: z.string().trim().min(5).max(3000),
      category: eventCategorySchema.optional(),
      location: z.string().trim().min(2).max(160),
      date: dateSchema,
      startTime: timeSchema,
      endTime: timeSchema.optional(),
      organizer: z.string().trim().min(2).max(140),
      capacity: z.coerce.number().int().min(1).max(10000).optional(),
      status: eventStatusSchema.optional(),
    })
    .strict(),
};

const updateEventSchema = {
  params: z.object({ id: objectIdSchema }),
  body: z
    .object({
      title: z.string().trim().min(2).max(160).optional(),
      description: z.string().trim().min(5).max(3000).optional(),
      category: eventCategorySchema.optional(),
      location: z.string().trim().min(2).max(160).optional(),
      date: dateSchema.optional(),
      startTime: timeSchema.optional(),
      endTime: z.union([timeSchema, z.literal('')]).optional(),
      organizer: z.string().trim().min(2).max(140).optional(),
      capacity: z.coerce.number().int().min(1).max(10000).optional(),
      status: eventStatusSchema.optional(),
    })
    .strict()
    .refine((d) => Object.keys(d).length > 0, 'At least one field must be provided'),
};

const listEventQuerySchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    sort: z.string().optional(),
    search: z.string().optional(),
    category: eventCategorySchema.optional(),
    status: eventStatusSchema.optional(),
    upcoming: booleanQuerySchema,
    startDate: dateSchema.optional(),
    endDate: dateSchema.optional(),
  }),
};

// 4. Complaints
const complaintCategorySchema = z.enum([
  'academic',
  'hostel',
  'facility',
  'fee',
  'it',
  'library',
  'transport',
  'other',
]);
const complaintPrioritySchema = z.enum(['low', 'medium', 'high', 'urgent']);
const complaintStatusSchema = z.enum(['Pending', 'In Progress', 'Resolved', 'Rejected']);

const createComplaintSchema = {
  body: z
    .object({
      category: complaintCategorySchema,
      priority: complaintPrioritySchema.optional(),
      subject: z.string().trim().min(3).max(160),
      description: z.string().trim().min(10).max(3000),
    })
    .strict('Students and submitters cannot set status or resolution fields.'),
};

const updateComplaintStatusSchema = {
  params: z.object({ id: objectIdSchema }),
  body: z
    .object({
      status: complaintStatusSchema,
      resolutionNote: z.string().trim().max(1000).optional(),
      assignedTo: objectIdSchema.nullable().optional(),
      priority: complaintPrioritySchema.optional(),
    })
    .strict(),
};

const listComplaintQuerySchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    sort: z.string().optional(),
    search: z.string().optional(),
    category: complaintCategorySchema.optional(),
    priority: complaintPrioritySchema.optional(),
    status: complaintStatusSchema.optional(),
  }),
};

// 5. Users & Roles (Admin only)
const createUserSchema = {
  body: z
    .object({
      name: z.string().trim().min(2).max(80),
      email: z.string().trim().toLowerCase().email(),
      password: passwordSchema,
      role: roleEnumSchema,
      isActive: z.boolean().optional(),
      avatarUrl: z
        .string()
        .trim()
        .max(500)
        .refine((v) => v === '' || /^https?:\/\//i.test(v), 'Avatar URL must be http(s)')
        .optional(),
    })
    .strict(),
};

const updateUserSchema = {
  params: z.object({ id: objectIdSchema }),
  body: z
    .object({
      name: z.string().trim().min(2).max(80).optional(),
      role: roleEnumSchema.optional(),
      isActive: z.boolean().optional(),
      avatarUrl: z
        .string()
        .trim()
        .max(500)
        .refine((v) => v === '' || /^https?:\/\//i.test(v), 'Avatar URL must be http(s)')
        .optional(),
    })
    .strict()
    .refine((d) => Object.keys(d).length > 0, 'At least one field must be provided'),
};

const listUserQuerySchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    sort: z.string().optional(),
    search: z.string().optional(),
    role: roleEnumSchema.optional(),
    isActive: booleanQuerySchema,
  }),
};

module.exports = {
  createFeeSchema,
  updateFeeSchema,
  recordFeePaymentSchema,
  listFeeQuerySchema,
  createNoticeSchema,
  updateNoticeSchema,
  listNoticeQuerySchema,
  createEventSchema,
  updateEventSchema,
  listEventQuerySchema,
  createComplaintSchema,
  updateComplaintStatusSchema,
  listComplaintQuerySchema,
  createUserSchema,
  updateUserSchema,
  listUserQuerySchema,
};
