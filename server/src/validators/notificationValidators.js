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
      isRead: z.enum(['true', 'false']).optional(),
    })
    .strict(),
};

module.exports = {
  notificationIdParamSchema,
  listNotificationsQuerySchema,
};
