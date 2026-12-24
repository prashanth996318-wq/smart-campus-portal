const Attendance = require('../models/Attendance');
const AttendanceSession = require('../models/AttendanceSession');
const QrCheckIn = require('../models/QrCheckIn');
const Course = require('../models/Course');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const {
  generateNonce,
  generateSessionCode,
  signQrToken,
  verifyQrToken,
  expireSessionIfNeeded,
  processStudentCheckIn,
} = require('../services/qrAttendanceService');

const ensureFacultyCourseOwnership = async (user, courseId) => {
  const course = await Course.findById(courseId);
  if (!course) throw ApiError.notFound('Course not found.');
  if (user.role === 'faculty' && String(course.faculty) !== String(user._id)) {
    throw ApiError.forbidden('You can only start QR attendance sessions for your assigned courses.');
  }
  return course;
};

const ensureSessionAccess = async (user, sessionId) => {
  const session = await AttendanceSession.findById(sessionId).populate('course', 'code name semester');
  if (!session) throw ApiError.notFound('Attendance session not found.');
  if (user.role === 'faculty' && String(session.faculty) !== String(user._id)) {
    throw ApiError.forbidden('You can only manage your own QR attendance sessions.');
  }
  return session;
};

/**
 * POST /api/v1/attendance/qr/sessions  (Faculty, Admin)
 */
const startSession = asyncHandler(async (req, res) => {
  const {
    course,
    date,
    section = 'A',
    sessionLabel = 'Lecture Session',
    durationMinutes = 10,
    rotationIntervalSeconds = 20,
    allowCodeFallback = true,
  } = req.body;

  const courseDoc = await ensureFacultyCourseOwnership(req.user, course);
  const normalizedDate = Attendance.normalizeUtcDate(date || new Date());
  const normalizedSection = String(section).toUpperCase().trim();

  // Expire any stale active session for this course+date+section first
  const existingActive = await AttendanceSession.findOne({
    course,
    date: normalizedDate,
    section: normalizedSection,
    status: 'active',
  });
  if (existingActive) {
    await expireSessionIfNeeded(existingActive);
    if (existingActive.status === 'active') {
      throw ApiError.conflict(
        'An active QR attendance session already exists for this course, date, and section.'
      );
    }
  }

  const now = new Date();
  const expiresAt = new Date(now.getTime() + durationMinutes * 60 * 1000);

  let session;
  try {
    session = await AttendanceSession.create({
      sessionCode: generateSessionCode(),
      course,
      faculty: req.user._id,
      date: normalizedDate,
      section: normalizedSection,
      sessionLabel,
      status: 'active',
      durationMinutes,
      rotationIntervalSeconds,
      allowCodeFallback,
      startedAt: now,
      expiresAt,
      tokenVersion: 1,
      currentNonce: generateNonce(),
    });
  } catch (err) {
    if (err && err.code === 11000) {
      throw ApiError.conflict('An active QR attendance session already exists for this class.');
    }
    throw err;
  }

  const { qrToken, tokenExpiresAt } = signQrToken(session);

  return res.status(201).json({
    success: true,
    message: 'QR attendance session started.',
    data: {
      session,
      course: { _id: courseDoc._id, code: courseDoc.code, name: courseDoc.name },
      qrToken,
      tokenExpiresAt,
      checkIns: [],
      totalCheckIns: 0,
    },
  });
});

/**
 * GET /api/v1/attendance/qr/sessions  (Faculty, Admin)
 */
const listSessions = asyncHandler(async (req, res) => {
  const filter = req.user.role === 'faculty' ? { faculty: req.user._id } : {};
  const sessions = await AttendanceSession.find(filter)
    .populate('course', 'code name semester')
    .sort({ createdAt: -1 })
    .limit(25);

  await Promise.all(sessions.map((s) => expireSessionIfNeeded(s)));

  const counts = await QrCheckIn.aggregate([
    { $match: { session: { $in: sessions.map((s) => s._id) } } },
    { $group: { _id: '$session', count: { $sum: 1 } } },
  ]);
  const countMap = new Map(counts.map((c) => [String(c._id), c.count]));

  return res.status(200).json({
    success: true,
    data: sessions.map((s) => ({
      ...s.toJSON(),
      totalCheckIns: countMap.get(String(s._id)) || 0,
    })),
  });
});

/**
 * GET /api/v1/attendance/qr/sessions/:id  (Faculty owner, Admin)
 */
const getSessionDetails = asyncHandler(async (req, res) => {
  const session = await ensureSessionAccess(req.user, req.params.id);
  await expireSessionIfNeeded(session);

  const checkIns = await QrCheckIn.find({ session: session._id })
    .populate('student', 'name email')
    .sort({ checkedInAt: -1 });

  const tokenData = session.status === 'active' ? signQrToken(session) : { qrToken: null, tokenExpiresAt: null };

  return res.status(200).json({
    success: true,
    data: {
      session,
      ...tokenData,
      checkIns,
      totalCheckIns: checkIns.length,
    },
  });
});

/**
 * POST /api/v1/attendance/qr/sessions/:id/rotate  (Faculty owner, Admin)
 */
const rotateSessionToken = asyncHandler(async (req, res) => {
  const session = await ensureSessionAccess(req.user, req.params.id);
  await expireSessionIfNeeded(session);

  if (session.status !== 'active') {
    throw ApiError.badRequest('Cannot rotate QR token for a closed or expired session.');
  }

  session.previousNonce = session.currentNonce;
  session.previousNonceValidUntil = new Date(Date.now() + 5000);
  session.currentNonce = generateNonce();
  session.tokenVersion += 1;
  await session.save();

  const { qrToken, tokenExpiresAt } = signQrToken(session);

  return res.status(200).json({
    success: true,
    data: {
      sessionId: session._id,
      tokenVersion: session.tokenVersion,
      qrToken,
      tokenExpiresAt,
      expiresAt: session.expiresAt,
    },
  });
});

/**
 * PATCH /api/v1/attendance/qr/sessions/:id/close  (Faculty owner, Admin)
 */
const closeSession = asyncHandler(async (req, res) => {
  const session = await ensureSessionAccess(req.user, req.params.id);
  if (session.status === 'active') {
    session.status = 'closed';
    session.closedAt = new Date();
    await session.save();
  }

  return res.status(200).json({
    success: true,
    message: 'QR attendance session closed.',
    data: session,
  });
});

/**
 * POST /api/v1/attendance/qr/scan  (Student only)
 */
const scanCheckIn = asyncHandler(async (req, res) => {
  const { qrToken, sessionCode } = req.body;
  let session;
  let method = 'qr_camera';
  let tokenVersion = 1;

  if (qrToken) {
    const payload = verifyQrToken(qrToken);
    session = await AttendanceSession.findById(payload.sid);
    if (!session) {
      throw ApiError.notFound('Attendance session not found.');
    }
    await expireSessionIfNeeded(session);
    if (session.status !== 'active') {
      throw ApiError.badRequest(
        session.status === 'expired'
          ? 'This attendance session has expired.'
          : 'This attendance session has been closed.'
      );
    }

    const matchesCurrent =
      payload.v === session.tokenVersion && payload.n === session.currentNonce;
    const matchesGracePrevious =
      payload.v === session.tokenVersion - 1 &&
      session.previousNonce &&
      payload.n === session.previousNonce &&
      session.previousNonceValidUntil &&
      Date.now() <= new Date(session.previousNonceValidUntil).getTime();

    if (!matchesCurrent && !matchesGracePrevious) {
      throw ApiError.unauthorized(
        'This QR code has rotated or been invalidated. Please scan the latest QR code.'
      );
    }
    tokenVersion = payload.v;
  } else {
    method = 'session_code';
    session = await AttendanceSession.findOne({
      sessionCode: String(sessionCode).trim().toUpperCase(),
    });
    if (!session) {
      throw ApiError.notFound('Invalid session code. Please verify with your faculty.');
    }
    if (!session.allowCodeFallback) {
      throw ApiError.forbidden('Session code fallback is disabled for this class; please scan the QR code.');
    }
    tokenVersion = session.tokenVersion;
  }

  const result = await processStudentCheckIn({
    studentUser: req.user,
    session,
    method,
    tokenVersion,
    userAgent: req.get('user-agent') || '',
  });

  return res.status(201).json({
    success: true,
    message: `Attendance marked Present for ${result.course.code} (${result.course.name}).`,
    data: result,
  });
});

module.exports = {
  startSession,
  listSessions,
  getSessionDetails,
  rotateSessionToken,
  closeSession,
  scanCheckIn,
};
