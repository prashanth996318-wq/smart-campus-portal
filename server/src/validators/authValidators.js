const { z } = require('zod');

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password cannot exceed 72 characters')
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
  .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
  .regex(/\d/, 'Password must contain at least one number');

const registerSchema = {
  body: z
    .object({
      name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
      email: z.string().trim().toLowerCase().email('Please provide a valid email address'),
      password: passwordSchema,
      rollNumber: z.string().trim().min(3).max(30).optional(),
      enrollmentNo: z.string().trim().min(3).max(30).optional(),
      department: z.string().regex(objectIdRegex, 'Invalid department ID').optional(),
      semester: z.coerce.number().int().min(1).max(12).optional(),
      section: z.string().trim().min(1).max(10).optional(),
      batchYear: z.coerce.number().int().min(2000).max(2100).optional(),
      phone: z.string().trim().max(20).optional(),
    })
    .strict('Unexpected fields are not allowed during registration. Public registration is Student-only.'),
};

const loginSchema = {
  body: z
    .object({
      email: z.string().trim().toLowerCase().email('Please provide a valid email address'),
      password: z.string().min(1, 'Password is required'),
    })
    .strict(),
};

const refreshSchema = {
  body: z
    .object({
      refreshToken: z.string().min(1).optional(),
    })
    .optional(),
};

const updateMeSchema = {
  body: z
    .object({
      name: z.string().trim().min(2).max(80).optional(),
      avatarUrl: z
        .string()
        .trim()
        .max(500)
        .refine(
          (val) => val === '' || /^https?:\/\//i.test(val),
          'Avatar URL must start with http:// or https://'
        )
        .optional(),
      phone: z.string().trim().max(20).optional(),
      address: z.string().trim().max(300).optional(),
      guardianName: z.string().trim().max(80).optional(),
      guardianPhone: z.string().trim().max(20).optional(),
      specialization: z.string().trim().max(160).optional(),
      officeRoom: z.string().trim().max(40).optional(),
    })
    .strict('Only permitted profile fields can be updated here.'),
};

const changePasswordSchema = {
  body: z
    .object({
      currentPassword: z.string().min(1, 'Current password is required'),
      newPassword: passwordSchema,
    })
    .strict()
    .refine((data) => data.currentPassword !== data.newPassword, {
      message: 'New password must be different from current password',
      path: ['newPassword'],
    }),
};

module.exports = {
  registerSchema,
  loginSchema,
  refreshSchema,
  updateMeSchema,
  changePasswordSchema,
};
