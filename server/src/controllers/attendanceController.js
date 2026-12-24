const mongoose = require('mongoose');
const Attendance = require('../models/Attendance');
const Course = require('../models/Course');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { parsePagination, sendPaginatedResponse } = require('../utils/pagination');
const { notifyAttendanceChange } = require('../services/notificationService');
const { getAcademicConfig, computeCreditedAttended } = require('../services/academicIntelligenceService');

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

const ATTENDANCE_POPULATE = [
  { path: 'course', select: 'code name semester department faculty' },
  { path: 'student', select: 'name email avatarUrl' },
  { path: 'markedBy', select: 'name email role' },
];

const ensureCourseAccess = async (user, courseId) => {
  const course = await Course.findById(courseId);
  if (!course) {
    throw ApiError.notFound('Course not found.');
  }
  if (user.role === 'faculty' && String(course.faculty) !== String(user._id)) {
    throw ApiError.forbidden('You can only manage attendance for your assigned courses.');
  }
  return course;
};

/**
 * GET /api/v1/attendance
 */
const listAttendance = asyncHandler(async (req, res) => {
  const { page, limit, skip, sort } = parsePagination(req.query, {
    allowedSortFields: ['date', 'status', 'createdAt', 'updatedAt'],
    defaultSort: '-date',
  });

  const filter = {};

  if (req.user.role === 'student') {
    if (req.query.student && String(req.query.student) !== String(req.user._id)) {
      throw ApiError.forbidden('Students can only view their own attendance records.');
    }
    filter.student = req.user._id;
  } else if (req.user.role === 'faculty') {
    const assignedCourseIds = await Course.find({ faculty: req.user._id }).distinct('_id');
    if (req.query.course) {
      const allowed = assignedCourseIds.some((id) => String(id) === String(req.query.course));
      if (!allowed) {
        throw ApiError.forbidden('You can only view attendance for your assigned courses.');
      }
      filter.course = req.query.course;
    } else {
      if (assignedCourseIds.length === 0) {
        return sendPaginatedResponse(res, { data: [], page, limit, total: 0 });
      }
      filter.course = { $in: assignedCourseIds };
    }
    if (req.query.student) filter.student = req.query.student;
  } else {
    // Admin
    if (req.query.course) filter.course = req.query.course;
    if (req.query.student) filter.student = req.query.student;
  }

  if (req.query.status) filter.status = req.query.status;

  if (req.query.date) {
    filter.date = Attendance.normalizeUtcDate(req.query.date);
  } else if (req.query.startDate || req.query.endDate) {
    filter.date = {};
    if (req.query.startDate) filter.date.$gte = Attendance.normalizeUtcDate(req.query.startDate);
    if (req.query.endDate) filter.date.$lte = Attendance.normalizeUtcDate(req.query.endDate);
  }

  const [records, total] = await Promise.all([
    Attendance.find(filter).populate(ATTENDANCE_POPULATE).sort(sort).skip(skip).limit(limit),
    Attendance.countDocuments(filter),
  ]);

  return sendPaginatedResponse(res, {
    data: records,
    page,
    limit,
    total,
  });
});

/**
 * GET /api/v1/attendance/report
 * Aggregated summary by course & student with role-based scoping.
 */
const getAttendanceReport = asyncHandler(async (req, res) => {
  const match = {};

  if (req.user.role === 'student') {
    if (req.query.student && String(req.query.student) !== String(req.user._id)) {
      throw ApiError.forbidden('Students can only view their own attendance report.');
    }
    match.student = req.user._id;
    if (req.query.course) match.course = new mongoose.Types.ObjectId(req.query.course);
  } else if (req.user.role === 'faculty') {
    const assignedCourseIds = await Course.find({ faculty: req.user._id }).distinct('_id');
    if (req.query.course) {
      const allowed = assignedCourseIds.some((id) => String(id) === String(req.query.course));
      if (!allowed) {
        throw ApiError.forbidden('You can only generate reports for your assigned courses.');
      }
      match.course = new mongoose.Types.ObjectId(req.query.course);
    } else {
      if (assignedCourseIds.length === 0) {
        return res.status(200).json({
          success: true,
          data: {
            summary: { total: 0, present: 0, absent: 0, late: 0, excused: 0, attendancePercentage: 0 },
            breakdown: [],
          },
        });
      }
      match.course = { $in: assignedCourseIds };
    }
    if (req.query.student) match.student = new mongoose.Types.ObjectId(req.query.student);
  } else {
    if (req.query.course) match.course = new mongoose.Types.ObjectId(req.query.course);
    if (req.query.student) match.student = new mongoose.Types.ObjectId(req.query.student);
  }

  if (req.query.startDate || req.query.endDate) {
    match.date = {};
    if (req.query.startDate) match.date.$gte = Attendance.normalizeUtcDate(req.query.startDate);
    if (req.query.endDate) match.date.$lte = Attendance.normalizeUtcDate(req.query.endDate);
  }

  const groupField = req.user.role === 'student' ? '$course' : '$student';

  const [overallRows, breakdown] = await Promise.all([
    Attendance.aggregate([
      { $match: match },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          present: { $sum: { $cond: [{ $eq: ['$status', 'present'] }, 1, 0] } },
          absent: { $sum: { $cond: [{ $eq: ['$status', 'absent'] }, 1, 0] } },
          late: { $sum: { $cond: [{ $eq: ['$status', 'late'] }, 1, 0] } },
          excused: { $sum: { $cond: [{ $eq: ['$status', 'excused'] }, 1, 0] } },
        },
      },
    ]),
    Attendance.aggregate([
      { $match: match },
      {
        $group: {
          _id: { course: '$course', student: req.user.role === 'student' ? '$student' : groupField },
          total: { $sum: 1 },
          present: { $sum: { $cond: [{ $eq: ['$status', 'present'] }, 1, 0] } },
          absent: { $sum: { $cond: [{ $eq: ['$status', 'absent'] }, 1, 0] } },
          late: { $sum: { $cond: [{ $eq: ['$status', 'late'] }, 1, 0] } },
          excused: { $sum: { $cond: [{ $eq: ['$status', 'excused'] }, 1, 0] } },
        },
      },
      {
        $lookup: {
          from: 'courses',
          localField: '_id.course',
          foreignField: '_id',
          as: 'courseInfo',
        },
      },
      {
        $lookup: {
          from: 'users',
          localField: '_id.student',
          foreignField: '_id',
          as: 'studentInfo',
        },
      },
      {
        $project: {
          _id: 0,
          course: {
            _id: { $arrayElemAt: ['$courseInfo._id', 0] },
            code: { $arrayElemAt: ['$courseInfo.code', 0] },
            name: { $arrayElemAt: ['$courseInfo.name', 0] },
          },
          student: {
            _id: { $arrayElemAt: ['$studentInfo._id', 0] },
            name: { $arrayElemAt: ['$studentInfo.name', 0] },
            email: { $arrayElemAt: ['$studentInfo.email', 0] },
          },
          total: 1,
          present: 1,
          absent: 1,
          late: 1,
          excused: 1,
          attendancePercentage: {
            $cond: [
              { $gt: ['$total', 0] },
              {
                $round: [
                  {
                    $multiply: [
                      { $divide: [{ $add: ['$present', '$late', '$excused'] }, '$total'] },
                      100,
                    ],
                  },
                  2,
                ],
              },
              0,
            ],
          },
        },
      },
      { $sort: { 'course.code': 1, 'student.name': 1 } },
    ]),
  ]);

  const raw = overallRows[0] || { total: 0, present: 0, absent: 0, late: 0, excused: 0 };
  const attendancePercentage =
    raw.total > 0
      ? Math.round(((raw.present + raw.late + raw.excused) / raw.total) * 10000) / 100
      : 0;

  return res.status(200).json({
    success: true,
    data: {
      summary: {
        total: raw.total,
        present: raw.present,
        absent: raw.absent,
        late: raw.late,
        excused: raw.excused,
        attendancePercentage,
      },
      breakdown,
    },
  });
});

/**
 * POST /api/v1/attendance  (Admin, Faculty for assigned courses)
 */
const markAttendance = asyncHandler(async (req, res) => {
  const { course, student, date, status, remarks } = req.body;

  const courseDoc = await ensureCourseAccess(req.user, course);

  const studentUser = await User.findById(student);
  if (!studentUser || studentUser.role !== 'student') {
    throw ApiError.badRequest('Student user not found.');
  }

  const normalizedDate = Attendance.normalizeUtcDate(date);
  const duplicate = await Attendance.exists({ course, student, date: normalizedDate });
  if (duplicate) {
    throw ApiError.conflict(
      'Attendance has already been marked for this student, course, and date.'
    );
  }

  const previousOverallPct = await getStudentOverallPct(student);

  const record = await Attendance.create({
    course,
    student,
    date: normalizedDate,
    status,
    markedBy: req.user._id,
    remarks: remarks || '',
  });

  await notifyAttendanceChange({
    action: 'mark',
    record,
    courseDoc,
    markedByUser: req.user,
    previousOverallPct,
  });

  const populated = await record.populate(ATTENDANCE_POPULATE);

  return res.status(201).json({
    success: true,
    message: 'Attendance marked successfully.',
    data: populated,
  });
});

/**
 * POST /api/v1/attendance/bulk  (Admin, Faculty for assigned courses)
 */
const markBulkAttendance = asyncHandler(async (req, res) => {
  const { course, date, records } = req.body;

  const courseDoc = await ensureCourseAccess(req.user, course);

  const studentIds = records.map((r) => String(r.student));
  if (new Set(studentIds).size !== studentIds.length) {
    throw ApiError.badRequest('Duplicate student entries found in the bulk attendance payload.');
  }

  const validStudents = await User.countDocuments({
    _id: { $in: studentIds },
    role: 'student',
  });
  if (validStudents !== studentIds.length) {
    throw ApiError.badRequest('One or more student IDs are invalid or not student accounts.');
  }

  const normalizedDate = Attendance.normalizeUtcDate(date);
  const existing = await Attendance.find({
    course,
    student: { $in: studentIds },
    date: normalizedDate,
  }).select('student');

  if (existing.length > 0) {
    throw ApiError.conflict(
      `Attendance already exists for ${existing.length} student(s) on this course and date.`,
      existing.map((e) => ({ field: 'student', message: `Duplicate for student ${e.student}` }))
    );
  }

  const prevPctMap = new Map();
  await Promise.all(
    studentIds.map(async (sid) => {
      prevPctMap.set(sid, await getStudentOverallPct(sid));
    })
  );

  const docs = records.map((r) => ({
    course,
    student: r.student,
    date: normalizedDate,
    status: r.status,
    markedBy: req.user._id,
    remarks: r.remarks || '',
  }));

  const inserted = await Attendance.insertMany(docs, { ordered: true });

  await Promise.all(
    inserted.map((rec) =>
      notifyAttendanceChange({
        action: 'bulk',
        record: rec,
        courseDoc,
        markedByUser: req.user,
        previousOverallPct: prevPctMap.get(String(rec.student)) ?? null,
      })
    )
  );

  return res.status(201).json({
    success: true,
    message: `Attendance marked for ${inserted.length} student(s).`,
    data: inserted,
  });
});

/**
 * PATCH /api/v1/attendance/:id  (Admin, Faculty for assigned courses)
 */
const updateAttendance = asyncHandler(async (req, res) => {
  const record = await Attendance.findById(req.params.id);
  if (!record) {
    throw ApiError.notFound('Attendance record not found.');
  }

  const courseDoc = await ensureCourseAccess(req.user, record.course);

  const previousStatus = record.status;
  const previousOverallPct =
    req.body.status !== undefined && req.body.status !== previousStatus
      ? await getStudentOverallPct(record.student)
      : null;

  if (req.body.status !== undefined) record.status = req.body.status;
  if (req.body.remarks !== undefined) record.remarks = req.body.remarks;
  record.markedBy = req.user._id;
  await record.save();

  if (previousStatus !== record.status) {
    await notifyAttendanceChange({
      action: 'correction',
      record,
      previousStatus,
      courseDoc,
      markedByUser: req.user,
      previousOverallPct,
    });
  }

  const populated = await record.populate(ATTENDANCE_POPULATE);

  return res.status(200).json({
    success: true,
    message: 'Attendance updated successfully.',
    data: populated,
  });
});

/**
 * DELETE /api/v1/attendance/:id  (Admin, Faculty for assigned courses)
 */
const deleteAttendance = asyncHandler(async (req, res) => {
  const record = await Attendance.findById(req.params.id);
  if (!record) {
    throw ApiError.notFound('Attendance record not found.');
  }

  const courseDoc = await ensureCourseAccess(req.user, record.course);
  const snapshot = {
    _id: record._id,
    course: record.course,
    student: record.student,
    date: record.date,
    status: record.status,
  };
  const previousOverallPct = await getStudentOverallPct(record.student);
  await record.deleteOne();

  await notifyAttendanceChange({
    action: 'delete',
    record: snapshot,
    courseDoc,
    markedByUser: req.user,
    previousOverallPct,
  });

  return res.status(200).json({
    success: true,
    message: 'Attendance record deleted successfully.',
  });
});

module.exports = {
  listAttendance,
  getAttendanceReport,
  markAttendance,
  markBulkAttendance,
  updateAttendance,
  deleteAttendance,
};
