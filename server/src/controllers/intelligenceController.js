const AcademicConfig = require('../models/AcademicConfig');
const AcademicNote = require('../models/AcademicNote');
const Course = require('../models/Course');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const {
  getAcademicConfig,
  calculateAttendanceRecovery,
  getStudentIntelligence,
  getFacultyIntelligence,
  getAdminIntelligence,
} = require('../services/academicIntelligenceService');

/**
 * GET /api/v1/intelligence/me (Student)
 */
const getMyIntelligence = asyncHandler(async (req, res) => {
  const data = await getStudentIntelligence(req.user._id);
  return res.status(200).json({ success: true, data });
});

/**
 * POST /api/v1/intelligence/calculator (All authenticated roles)
 */
const runCalculator = asyncHandler(async (req, res) => {
  const result = calculateAttendanceRecovery(req.body);
  return res.status(200).json({ success: true, data: result });
});

/**
 * GET /api/v1/intelligence/faculty (Faculty, Admin)
 */
const getFacultyDashboardIntelligence = asyncHandler(async (req, res) => {
  const courseId = req.query.course || undefined;
  if (courseId && req.user.role === 'faculty') {
    const course = await Course.findById(courseId);
    if (!course) throw ApiError.notFound('Course not found.');
    if (String(course.faculty) !== String(req.user._id)) {
      throw ApiError.forbidden('You can only view academic intelligence for your assigned courses.');
    }
  }
  const data = await getFacultyIntelligence(req.user._id, { courseId });
  return res.status(200).json({ success: true, data });
});

/**
 * GET /api/v1/intelligence/admin (Admin only)
 */
const getAdminDashboardIntelligence = asyncHandler(async (req, res) => {
  const data = await getAdminIntelligence({
    search: req.query.search || '',
    page: req.query.page || 1,
    limit: req.query.limit || 10,
  });
  return res.status(200).json({ success: true, data });
});

/**
 * GET /api/v1/intelligence/config (Admin, Faculty, Student read-only policy)
 */
const getConfig = asyncHandler(async (_req, res) => {
  const config = await getAcademicConfig();
  return res.status(200).json({ success: true, data: config });
});

/**
 * PATCH /api/v1/intelligence/config (Admin only)
 */
const updateConfig = asyncHandler(async (req, res) => {
  const cfg = await getAcademicConfig();
  Object.assign(cfg, req.body, { updatedBy: req.user._id });
  await cfg.save();
  return res.status(200).json({
    success: true,
    message: 'Academic intelligence thresholds updated.',
    data: cfg,
  });
});

/**
 * POST /api/v1/intelligence/notes (Faculty for assigned courses, Admin)
 */
const createNote = asyncHandler(async (req, res) => {
  const { student, course, note, status } = req.body;
  const studentUser = await User.findById(student);
  if (!studentUser || studentUser.role !== 'student') {
    throw ApiError.badRequest('Target user must be a student.');
  }

  if (req.user.role === 'faculty') {
    if (!course) {
      throw ApiError.badRequest('Faculty intervention notes must reference an assigned course.');
    }
    const courseDoc = await Course.findById(course);
    if (!courseDoc) throw ApiError.notFound('Course not found.');
    if (String(courseDoc.faculty) !== String(req.user._id)) {
      throw ApiError.forbidden('You can only add notes for your assigned courses.');
    }
  }

  const created = await AcademicNote.create({
    student,
    course: course || null,
    author: req.user._id,
    note,
    status: status || 'open',
  });

  const populated = await created.populate([
    { path: 'student', select: 'name email' },
    { path: 'course', select: 'code name' },
    { path: 'author', select: 'name role' },
  ]);

  return res.status(201).json({
    success: true,
    message: 'Intervention note recorded.',
    data: populated,
  });
});

/**
 * PATCH /api/v1/intelligence/notes/:id (Faculty own notes / Admin)
 */
const updateNote = asyncHandler(async (req, res) => {
  const existing = await AcademicNote.findById(req.params.id);
  if (!existing) throw ApiError.notFound('Note not found.');

  if (req.user.role === 'faculty' && String(existing.author) !== String(req.user._id)) {
    throw ApiError.forbidden('You can only update your own intervention notes.');
  }

  if (req.body.note !== undefined) existing.note = req.body.note;
  if (req.body.status !== undefined) existing.status = req.body.status;
  await existing.save();

  const populated = await existing.populate([
    { path: 'student', select: 'name email' },
    { path: 'course', select: 'code name' },
    { path: 'author', select: 'name role' },
  ]);

  return res.status(200).json({
    success: true,
    message: 'Intervention note updated.',
    data: populated,
  });
});

module.exports = {
  getMyIntelligence,
  runCalculator,
  getFacultyDashboardIntelligence,
  getAdminDashboardIntelligence,
  getConfig,
  updateConfig,
  createNote,
  updateNote,
};
