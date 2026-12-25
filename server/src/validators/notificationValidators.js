const { z } = require('zod');

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

const notificationIdParamSchema = {
  params: z
    .object({
      id: z.string().regex(objectIdRegex, 'Invalid notification ID format'),
    })
    .strict(),
};

const listNotificationsQuerySchema = {
  query: z
    .object({
      page: z.string().regex(/^\d+$/).optional(),
      limit: z.string().regex(/^\d+$/).optional(),
      category: z
        .enum([
          'attendance',
          'academic_alert',
          'exam',
          'timetable',
          'fee',
          'event',
          'complaint',
          'notice',
          'system',
        ])
        .optional(),
      priority: z.enum(['low', 'normal', 'high', 'urgent']).optional(),
      isRead: z.enum(['true', 'false']).optional(),
      search: z.string().trim().max(120).optional(),
    })
    .strict(),
};

const updatePreferencesSchema = {
  body: z
    .object({
      attendance: z.boolean().optional(),
      academic: z.boolean().optional(),
      timetable: z.boolean().optional(),
      fees: z.boolean().optional(),
      notices: z.boolean().optional(),
      events: z.boolean().optional(),
      complaints: z.boolean().optional(),
    })
    .strict(),
};

module.exports = {
  notificationIdParamSchema,
  listNotificationsQuerySchema,
  updatePreferencesSchema,
};
