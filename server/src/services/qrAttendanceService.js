const crypto = require('node:crypto');
const { env } = require('../config/env');
const Attendance = require('../models/Attendance');
const AttendanceSession = require('../models/AttendanceSession');
const QrCheckIn = require('../models/QrCheckIn');
const Course = require('../models/Course');
const StudentProfile = require('../models/StudentProfile');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const { notifyAttendanceChange } = require('./notificationService');
const { getAcademicConfig, computeCreditedAttended } = require('./academicIntelligenceService');
const { emitToUser } = require('../realtime/socketServer');

const TOKEN_PREFIX = 'scqr1';

const getSigningSecret = () => {
  // Derive a dedicated key from JWT_ACCESS_SECRET so QR tokens cannot be confused with JWTs
  return crypto
    .createHash('sha256')
    .update(`smart-campus-qr:${env.jwtAccessSecret}`)
    .digest();
};

const generateNonce = () => crypto.randomBytes(16).toString('hex');

const generateSessionCode = () => `SC-${crypto.randomInt(100000, 999999)}`;

const signQrToken = (session) => {
  const nowMs = Date.now();
  const windowMs = (session.rotationIntervalSeconds + 8) * 1000;
  const exp = Math.min(nowMs + windowMs, new Date(session.expiresAt).getTime());

  const payloadObj = {
    sid: String(session._id),
    v: session.tokenVersion,
    n: session.currentNonce,
    exp,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payloadObj), 'utf8').toString('base64url');
  const sigB64 = crypto
    .createHmac('sha256', getSigningSecret())
    .update(`${TOKEN_PREFIX}.${payloadB64}`)
    .digest('base64url');

  return {
    qrToken: `${TOKEN_PREFIX}.${payloadB64}.${sigB64}`,
    tokenExpiresAt: new Date(exp).toISOString(),
  };
};

const verifyQrToken = (token) => {
  if (typeof token !== 'string') {
    throw ApiError.badRequest('QR token must be a valid string.');
  }
  const parts = token.trim().split('.');
  if (parts.length !== 3 || parts[0] !== TOKEN_PREFIX) {
    throw ApiError.badRequest('Invalid QR code format.');
  }

  const [, payloadB64, sigB64] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(`${TOKEN_PREFIX}.${payloadB64}`)
    .digest('base64url');

  const sigBuf = Buffer.from(sigB64);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    throw ApiError.unauthorized('Invalid or tampered QR token.');
  }

  let payload;
  try {
    payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
  } catch {
    throw ApiError.badRequest('Malformed QR token payload.');
  }

  if (!payload?.sid || !payload?.n || typeof payload?.v !== 'number' || typeof payload?.exp !== 'number') {
    throw ApiError.badRequest('Incomplete QR token payload.');
  }

  if (Date.now() > payload.exp) {
    throw ApiError.unauthorized('This QR code has expired. Please scan the latest QR code on screen.');
  }

  return payload;
};

const ensureStudentEnrolled = async (studentId, courseDoc, session) => {
  const profile = await StudentProfile.findOne({ user: studentId });
  if (!profile) {
    throw ApiError.forbidden('Student academic profile not found for enrollment verification.');
  }

  if (
    session?.section &&
    profile.section &&
    String(profile.section).toUpperCase().trim() !== String(session.section).toUpperCase().trim()
  ) {
    throw ApiError.forbidden(
      `This attendance session is restricted to Section ${session.section}.`
    );
  }

  if (Array.isArray(profile.courses) && profile.courses.length > 0) {
    const enrolled = profile.courses.some((cid) => String(cid) === String(courseDoc._id));
    if (!enrolled) {
      throw ApiError.forbidden('You are not enrolled in this course.');
    }
    return profile;
  }

  if (
    String(profile.department) !== String(courseDoc.department) ||
    Number(profile.semester) !== Number(courseDoc.semester)
  ) {
    throw ApiError.forbidden('You are not enrolled in this course department or semester.');
  }
  return profile;
};

const getStudentOverallPct = async (studentId) => {
  const [rows, cfg] = await Promise.all([
    Attendance.find({ student: studentId }).select('status'),
    getAcademicConfig(),
  ]);
  if (rows.length === 0) return null;
  const counts = rows.reduce(
    (acc, r) => {
      acc.total += 1;
      acc[r.status] = (acc[r.status] || 0) + 1;
      return acc;
    },
    { total: 0, present: 0, absent: 0, late: 0, excused: 0 }
  );
  const attended = computeCreditedAttended(counts, cfg);
  return Math.round((attended / counts.total) * 10000) / 100;
};

const expireSessionIfNeeded = async (session) => {
  if (session && session.status === 'active' && Date.now() >= new Date(session.expiresAt).getTime()) {
    session.status = 'expired';
    await session.save();
  }
  return session;
};

const processStudentCheckIn = async ({
  studentUser,
  session,
  method = 'qr_camera',
  tokenVersion,
  userAgent = '',
}) => {
  await expireSessionIfNeeded(session);
  if (session.status !== 'active') {
    throw ApiError.badRequest(
      session.status === 'expired'
        ? 'This attendance session has expired.'
        : 'This attendance session has been closed by faculty.'
    );
  }

  const courseDoc = await Course.findById(session.course);
  if (!courseDoc) {
    throw ApiError.notFound('Course not found for this attendance session.');
  }

  await ensureStudentEnrolled(studentUser._id, courseDoc, session);

  // Prevent duplicate attendance (manual or QR) for same student + course + date
  const existingAtt = await Attendance.findOne({
    course: session.course,
    student: studentUser._id,
    date: session.date,
  });
  if (existingAtt) {
    throw ApiError.conflict('Attendance has already been recorded for you in this class session.');
  }

  const existingCheckIn = await QrCheckIn.findOne({
    session: session._id,
    student: studentUser._id,
  });
  if (existingCheckIn) {
    throw ApiError.conflict('You have already checked in to this attendance session.');
  }

  const previousOverallPct = await getStudentOverallPct(studentUser._id);

  let attendanceRecord;
  try {
    attendanceRecord = await Attendance.create({
      course: session.course,
      student: studentUser._id,
      date: session.date,
      status: 'present',
      markedBy: session.faculty,
      remarks: method === 'qr_camera' ? 'QR Check-In' : 'Session Code Check-In',
    });
  } catch (err) {
    if (err && err.code === 11000) {
      throw ApiError.conflict('Attendance has already been recorded for you in this class session.');
    }
    throw err;
  }

  let checkIn;
  try {
    checkIn = await QrCheckIn.create({
      session: session._id,
      course: session.course,
      student: studentUser._id,
      attendanceRecord: attendanceRecord._id,
      date: session.date,
      tokenVersion: tokenVersion || session.tokenVersion,
      method,
      userAgent: String(userAgent || '').slice(0, 200),
    });
  } catch (err) {
    // Roll back Attendance if unique QrCheckIn index caught a race
    await Attendance.deleteOne({ _id: attendanceRecord._id }).catch(() => {});
    if (err && err.code === 11000) {
      throw ApiError.conflict('Duplicate check-in detected. Attendance already recorded.');
    }
    throw err;
  }

  const facultyUser = await User.findById(session.faculty).select('name email role');

  // Durable notification + Socket.IO delivery to student
  await notifyAttendanceChange({
    action: 'mark',
    record: attendanceRecord,
    courseDoc,
    markedByUser: facultyUser,
    previousOverallPct,
  });

  // Real-time update to Faculty session dashboard
  const totalCheckIns = await QrCheckIn.countDocuments({ session: session._id });
  emitToUser(session.faculty, 'qr-session:checkin', {
    sessionId: String(session._id),
    totalCheckIns,
    checkIn: {
      _id: checkIn._id,
      student: {
        _id: studentUser._id,
        name: studentUser.name,
        email: studentUser.email,
      },
      method: checkIn.method,
      checkedInAt: checkIn.checkedInAt,
    },
  });

  return {
    attendanceRecord,
    checkIn,
    course: {
      _id: courseDoc._id,
      code: courseDoc.code,
      name: courseDoc.name,
    },
  };
};

module.exports = {
  generateNonce,
  generateSessionCode,
  signQrToken,
  verifyQrToken,
  expireSessionIfNeeded,
  processStudentCheckIn,
};
