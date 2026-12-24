const { z } = require('zod');

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

const calculatorSchema = {
  body: z
    .object({
      attended: z.number().int().min(0).max(10000),
      total: z.number().int().min(0).max(10000),
      targetPercent: z.number().min(1).max(100).default(75),
      remainingScheduledClasses: z.number().int().min(0).max(500).nullable().optional(),
    })
    .strict(),
};

const updateConfigSchema = {
  body: z
    .object({
      minimumAttendancePercent: z.number().min(40).max(95).optional(),
      moderateRiskAttendancePercent: z.number().min(45).max(98).optional(),
      highRiskAttendancePercent: z.number().min(20).max(90).optional(),
      moderateRiskExamPercent: z.number().min(25).max(90).optional(),
      highRiskExamPercent: z.number().min(10).max(80).optional(),
      significantDropPercent: z.number().min(3).max(40).optional(),
      warningCooldownHours: z.number().int().min(1).max(720).optional(),
      countLateAsAttended: z.boolean().optional(),
      countExcusedAsAttended: z.boolean().optional(),
      institutionTimezone: z.string().trim().min(3).max(60).optional(),
    })
    .strict(),
};

const createNoteSchema = {
  body: z
    .object({
      student: z.string().regex(objectIdRegex, 'Invalid student ID'),
      course: z.string().regex(objectIdRegex, 'Invalid course ID').nullable().optional(),
      note: z.string().trim().min(5).max(500),
      status: z.enum(['open', 'reviewed', 'resolved']).optional(),
    })
    .strict(),
};

const updateNoteSchema = {
  params: z
    .object({
      id: z.string().regex(objectIdRegex, 'Invalid note ID'),
    })
    .strict(),
  body: z
    .object({
      note: z.string().trim().min(5).max(500).optional(),
      status: z.enum(['open', 'reviewed', 'resolved']).optional(),
    })
    .strict(),
};

module.exports = {
  calculatorSchema,
  updateConfigSchema,
  createNoteSchema,
  updateNoteSchema,
};
