const mongoose = require('mongoose');
const AcademicConfig = require('../models/AcademicConfig');
const Attendance = require('../models/Attendance');
const CertificateRequest = require('../models/CertificateRequest');
const Complaint = require('../models/Complaint');
const Course = require('../models/Course');
const Department = require('../models/Department');
const DigitalIdentity = require('../models/DigitalIdentity');
const Exam = require('../models/Exam');
const ExamResult = require('../models/ExamResult');
const FacultyProfile = require('../models/FacultyProfile');
const FeeRecord = require('../models/FeeRecord');
const IssuedCertificate = require('../models/IssuedCertificate');
const StudentProfile = require('../models/StudentProfile');
const TimetableSlot = require('../models/TimetableSlot');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const {
  calculateAttendanceRecovery,
  getAcademicConfig,
} = require('./academicIntelligenceService');

const IST_TIMEZONE = 'Asia/Kolkata';
const EXPORT_ROW_CAP = 5000;

const round2 = (n) => Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;
const toObjectId = (id) => new mongoose.Types.ObjectId(String(id));

/**
 * Parses YYYY-MM-DD strings into Asia/Kolkata (+05:30) UTC Date boundaries
 * for timestamp fields, plus UTC midnight boundaries for normalized Attendance.date.
 */
const parseDateBounds = (startDate, endDate) => {
  const istStart = startDate ? new Date(`${startDate}T00:00:00.000+05:30`) : null;
  const istEnd = endDate ? new Date(`${endDate}T23:59:59.999+05:30`) : null;
  const utcDayStart = startDate ? new Date(`${startDate}T00:00:00.000Z`) : null;
  const utcDayEnd = endDate ? new Date(`${endDate}T23:59:59.999Z`) : null;
  return { istStart, istEnd, utcDayStart, utcDayEnd };
};

const buildPaginationMeta = (page, limit, total) => ({
  page,
  limit,
  total,
  totalPages: Math.max(1, Math.ceil(total / limit)),
});

const escapeRegex = (str) => String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Resolves the course IDs a faculty member is authorized to access.
 */
const getFacultyCourseIds = async (facultyUserId) => {
  const [directCourses, slotCourses] = await Promise.all([
    Course.find({ faculty: facultyUserId }).select('_id').lean(),
    TimetableSlot.distinct('course', { faculty: facultyUserId, isActive: true }),
  ]);
  const map = new Map();
  directCourses.forEach((c) => map.set(String(c._id), c._id));
  slotCourses.forEach((id) => map.set(String(id), id));
  return Array.from(map.values());
};

/**
 * Resolves matching Student User IDs if department/semester/section/academicYear/student/search filters are present.
 */
const resolveFilteredStudentIds = async (filters) => {
  const hasStudentFilter =
    filters.department ||
    filters.semester ||
    filters.section ||
    filters.academicYear ||
    filters.student;

  if (!hasStudentFilter) return null;

  if (filters.student) {
    const profile = await StudentProfile.findOne({ user: filters.student }).lean();
    if (!profile) return [];
    if (filters.department && String(profile.department) !== String(filters.department)) return [];
    if (filters.semester && profile.semester !== filters.semester) return [];
    if (filters.section && profile.section !== filters.section) return [];
    if (filters.academicYear && profile.batchYear !== filters.academicYear) return [];
    return [toObjectId(filters.student)];
  }

  const query = {};
  if (filters.department) query.department = toObjectId(filters.department);
  if (filters.semester) query.semester = filters.semester;
  if (filters.section) query.section = filters.section;
  if (filters.academicYear) query.batchYear = filters.academicYear;

  const profiles = await StudentProfile.find(query).select('user').lean();
  return profiles.map((p) => p.user);
};

/**
 * Resolves matching Course IDs for course/department/semester filters + faculty ownership.
 */
const resolveAuthorizedCourseIds = async (user, filters) => {
  let facultyCourseIds = null;
  if (user.role === 'faculty') {
    facultyCourseIds = await getFacultyCourseIds(user._id);
    if (filters.course) {
      const allowed = facultyCourseIds.some((id) => String(id) === String(filters.course));
      if (!allowed) {
        throw ApiError.forbidden('You can only access reports for your assigned courses.');
      }
      return [toObjectId(filters.course)];
    }
  } else if (filters.course) {
    const courseQuery = { _id: toObjectId(filters.course) };
    if (filters.department) courseQuery.department = toObjectId(filters.department);
    if (filters.semester) courseQuery.semester = filters.semester;
    const found = await Course.find(courseQuery).select('_id').lean();
    return found.map((c) => c._id);
  }

  const hasCourseFilter = filters.department || filters.semester || facultyCourseIds !== null;
  if (!hasCourseFilter) return null;

  const courseQuery = {};
  if (facultyCourseIds !== null) {
    courseQuery._id = { $in: facultyCourseIds };
  }
  if (filters.department) courseQuery.department = toObjectId(filters.department);
  if (filters.semester) courseQuery.semester = filters.semester;

  const courses = await Course.find(courseQuery).select('_id').lean();
  return courses.map((c) => c._id);
};

const getReportFilterOptions = async (user) => {
  const departmentsPromise = Department.find({ isActive: true })
    .select('_id name code')
    .sort({ name: 1 })
    .lean();

  let courseQuery = { isActive: true };
  if (user.role === 'faculty') {
    const fIds = await getFacultyCourseIds(user._id);
    courseQuery = { _id: { $in: fIds } };
  } else if (user.role === 'student') {
    const profile = await StudentProfile.findOne({ user: user._id }).select('courses department semester').lean();
    const cIds = profile?.courses || [];
    courseQuery = { _id: { $in: cIds } };
  }

  const [departments, courses, semesters, sections, batchYears, exams] = await Promise.all([
    departmentsPromise,
    Course.find(courseQuery).select('_id code name department semester').sort({ code: 1 }).lean(),
    Course.distinct('semester', courseQuery),
    StudentProfile.distinct('section'),
    StudentProfile.distinct('batchYear'),
    user.role === 'student'
      ? Exam.find({ status: 'published' }).select('_id title course semester date').sort({ date: -1 }).limit(50).lean()
      : Exam.find(user.role === 'faculty' ? { course: courseQuery._id || { $exists: true } } : {})
          .select('_id title course semester date status')
          .sort({ date: -1 })
          .limit(80)
          .lean(),
  ]);

  return {
    departments,
    courses,
    semesters: semesters.filter(Boolean).sort((a, b) => a - b),
    sections: sections.filter(Boolean).sort(),
    academicYears: batchYears.filter(Boolean).sort((a, b) => b - a),
    exams,
  };
};

// ============================================================================
// A. ADMIN CAMPUS OVERVIEW REPORT
// ============================================================================
const getOverviewReport = async (user, filters = {}) => {
  if (user.role !== 'admin') {
    throw ApiError.forbidden('Only administrators can view the campus overview report.');
  }
  const config = await getAcademicConfig();
  const { istStart, istEnd, utcDayStart, utcDayEnd } = parseDateBounds(filters.startDate, filters.endDate);

  const studentQuery = { role: 'student', isActive: true };
  const facultyQuery = { role: 'faculty', isActive: true };

  const attMatch = {};
  if (utcDayStart || utcDayEnd) {
    attMatch.date = {};
    if (utcDayStart) attMatch.date.$gte = utcDayStart;
    if (utcDayEnd) attMatch.date.$lte = utcDayEnd;
  }

  const feeMatch = {};
  if (istStart || istEnd) {
    feeMatch.createdAt = {};
    if (istStart) feeMatch.createdAt.$gte = istStart;
    if (istEnd) feeMatch.createdAt.$lte = istEnd;
  }

  const complaintMatch = {};
  if (istStart || istEnd) {
    complaintMatch.createdAt = {};
    if (istStart) complaintMatch.createdAt.$gte = istStart;
    if (istEnd) complaintMatch.createdAt.$lte = istEnd;
  }

  const [
    totalStudents,
    totalFaculty,
    totalDepartments,
    totalCourses,
    attAgg,
    examAgg,
    feeAgg,
    complaintAgg,
    activeDigitalIds,
    issuedCertificates,
  ] = await Promise.all([
    User.countDocuments(studentQuery),
    User.countDocuments(facultyQuery),
    Department.countDocuments({ isActive: true }),
    Course.countDocuments({ isActive: true }),
    Attendance.aggregate([
      { $match: attMatch },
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
    ExamResult.aggregate([
      { $match: { isPublished: true } },
      {
        $lookup: {
          from: 'exams',
          localField: 'exam',
          foreignField: '_id',
          as: 'examDoc',
        },
      },
      { $unwind: '$examDoc' },
      {
        $project: {
          pct: {
            $cond: [
              { $gt: ['$examDoc.maxMarks', 0] },
              { $multiply: [{ $divide: ['$marksObtained', '$examDoc.maxMarks'] }, 100] },
              0,
            ],
          },
          passed: {
            $and: [
              { $eq: ['$isAbsent', false] },
              { $gte: ['$marksObtained', '$examDoc.passingMarks'] },
            ],
          },
        },
      },
      {
        $group: {
          _id: null,
          totalResults: { $sum: 1 },
          avgPercentage: { $avg: '$pct' },
          passCount: { $sum: { $cond: ['$passed', 1, 0] } },
        },
      },
    ]),
    FeeRecord.aggregate([
      { $match: feeMatch },
      {
        $group: {
          _id: null,
          totalBilled: { $sum: '$totalAmount' },
          totalCollected: { $sum: '$paidAmount' },
          totalOutstanding: { $sum: '$remainingBalance' },
          recordCount: { $sum: 1 },
        },
      },
    ]),
    Complaint.aggregate([
      { $match: complaintMatch },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
        },
      },
    ]),
    DigitalIdentity.countDocuments({ status: 'active', expiresAt: { $gt: new Date() } }),
    IssuedCertificate.countDocuments({}),
  ]);

  const attRow = attAgg[0] || { total: 0, present: 0, absent: 0, late: 0, excused: 0 };
  const credited =
    attRow.present +
    (config.countLateAsAttended ? attRow.late : 0) +
    (config.countExcusedAsAttended ? attRow.excused : 0);
  const attendancePercentage = attRow.total > 0 ? round2((credited / attRow.total) * 100) : null;

  const examRow = examAgg[0] || { totalResults: 0, avgPercentage: null, passCount: 0 };
  const feeRow = feeAgg[0] || { totalBilled: 0, totalCollected: 0, totalOutstanding: 0, recordCount: 0 };

  const complaintMap = complaintAgg.reduce((acc, row) => {
    acc[row._id] = row.count;
    return acc;
  }, {});
  const pendingComplaints = (complaintMap.Pending || 0) + (complaintMap['In Progress'] || 0);
  const totalComplaints = Object.values(complaintMap).reduce((s, v) => s + v, 0);

  return {
    reportType: 'overview',
    generatedAt: new Date().toISOString(),
    config: {
      minimumAttendancePercent: config.minimumAttendancePercent,
      countLateAsAttended: config.countLateAsAttended,
      countExcusedAsAttended: config.countExcusedAsAttended,
      timezone: config.institutionTimezone || IST_TIMEZONE,
    },
    summary: {
      totalStudents,
      totalFaculty,
      totalDepartments,
      totalCourses,
      attendanceRecords: attRow.total,
      overallAttendancePercentage: attendancePercentage,
      publishedExamResults: examRow.totalResults,
      averageExamPercentage: examRow.avgPercentage !== null ? round2(examRow.avgPercentage) : null,
      examPassRate:
        examRow.totalResults > 0 ? round2((examRow.passCount / examRow.totalResults) * 100) : null,
      totalBilledFees: round2(feeRow.totalBilled),
      totalCollectedFees: round2(feeRow.totalCollected),
      outstandingFees: round2(feeRow.totalOutstanding),
      pendingComplaints,
      totalComplaints,
      issuedCertificates,
      activeDigitalIds,
    },
  };
};

// ============================================================================
// B. ATTENDANCE REPORT (Admin & Faculty)
// ============================================================================
const getAttendanceReport = async (user, filters = {}, { forExport = false } = {}) => {
  if (!['admin', 'faculty'].includes(user.role)) {
    throw ApiError.forbidden('Students should use the My Progress report for personal attendance.');
  }

  const config = await getAcademicConfig();
  const { utcDayStart, utcDayEnd } = parseDateBounds(filters.startDate, filters.endDate);

  const [authorizedCourseIds, filteredStudentIds] = await Promise.all([
    resolveAuthorizedCourseIds(user, filters),
    resolveFilteredStudentIds(filters),
  ]);

  const match = {};
  if (utcDayStart || utcDayEnd) {
    match.date = {};
    if (utcDayStart) match.date.$gte = utcDayStart;
    if (utcDayEnd) match.date.$lte = utcDayEnd;
  }
  if (authorizedCourseIds !== null) {
    match.course = { $in: authorizedCourseIds.map(toObjectId) };
  }
  if (filteredStudentIds !== null) {
    match.student = { $in: filteredStudentIds.map(toObjectId) };
  }

  const lateCredit = config.countLateAsAttended ? 1 : 0;
  const excusedCredit = config.countExcusedAsAttended ? 1 : 0;

  // Main aggregation using $facet for summary, daily/weekly/monthly trends, QR vs manual, course-wise & department-wise
  const [facetResult] = await Attendance.aggregate([
    { $match: match },
    {
      $lookup: {
        from: 'qrcheckins',
        localField: '_id',
        foreignField: 'attendanceRecord',
        as: 'qrLink',
      },
    },
    {
      $lookup: {
        from: 'courses',
        localField: 'course',
        foreignField: '_id',
        as: 'courseDoc',
      },
    },
    { $unwind: { path: '$courseDoc', preserveNullAndEmptyArrays: true } },
    {
      $lookup: {
        from: 'departments',
        localField: 'courseDoc.department',
        foreignField: '_id',
        as: 'deptDoc',
      },
    },
    { $unwind: { path: '$deptDoc', preserveNullAndEmptyArrays: true } },
    {
      $addFields: {
        isCredited: {
          $cond: [
            {
              $or: [
                { $eq: ['$status', 'present'] },
                { $and: [{ $eq: ['$status', 'late'] }, { $eq: [lateCredit, 1] }] },
                { $and: [{ $eq: ['$status', 'excused'] }, { $eq: [excusedCredit, 1] }] },
              ],
            },
            1,
            0,
          ],
        },
        sourceType: { $cond: [{ $gt: [{ $size: '$qrLink' }, 0] }, 'qr', 'manual'] },
      },
    },
    {
      $facet: {
        totals: [
          {
            $group: {
              _id: null,
              total: { $sum: 1 },
              credited: { $sum: '$isCredited' },
              present: { $sum: { $cond: [{ $eq: ['$status', 'present'] }, 1, 0] } },
              absent: { $sum: { $cond: [{ $eq: ['$status', 'absent'] }, 1, 0] } },
              late: { $sum: { $cond: [{ $eq: ['$status', 'late'] }, 1, 0] } },
              excused: { $sum: { $cond: [{ $eq: ['$status', 'excused'] }, 1, 0] } },
              qrCount: { $sum: { $cond: [{ $eq: ['$sourceType', 'qr'] }, 1, 0] } },
              manualCount: { $sum: { $cond: [{ $eq: ['$sourceType', 'manual'] }, 1, 0] } },
            },
          },
        ],
        daily: [
          {
            $group: {
              _id: { $dateToString: { format: '%Y-%m-%d', date: '$date' } },
              total: { $sum: 1 },
              credited: { $sum: '$isCredited' },
              present: { $sum: { $cond: [{ $eq: ['$status', 'present'] }, 1, 0] } },
              absent: { $sum: { $cond: [{ $eq: ['$status', 'absent'] }, 1, 0] } },
              late: { $sum: { $cond: [{ $eq: ['$status', 'late'] }, 1, 0] } },
              excused: { $sum: { $cond: [{ $eq: ['$status', 'excused'] }, 1, 0] } },
            },
          },
          { $sort: { _id: 1 } },
          { $limit: 90 },
        ],
        weekly: [
          {
            $group: {
              _id: {
                $dateToString: {
                  format: '%Y-%m-%d',
                  date: { $dateTrunc: { date: '$date', unit: 'week', startOfWeek: 'monday' } },
                },
              },
              total: { $sum: 1 },
              credited: { $sum: '$isCredited' },
              present: { $sum: { $cond: [{ $eq: ['$status', 'present'] }, 1, 0] } },
              absent: { $sum: { $cond: [{ $eq: ['$status', 'absent'] }, 1, 0] } },
            },
          },
          { $sort: { _id: 1 } },
          { $limit: 52 },
        ],
        monthly: [
          {
            $group: {
              _id: { $dateToString: { format: '%Y-%m', date: '$date' } },
              total: { $sum: 1 },
              credited: { $sum: '$isCredited' },
              present: { $sum: { $cond: [{ $eq: ['$status', 'present'] }, 1, 0] } },
              absent: { $sum: { $cond: [{ $eq: ['$status', 'absent'] }, 1, 0] } },
              late: { $sum: { $cond: [{ $eq: ['$status', 'late'] }, 1, 0] } },
              excused: { $sum: { $cond: [{ $eq: ['$status', 'excused'] }, 1, 0] } },
            },
          },
          { $sort: { _id: 1 } },
        ],
        byDepartment: [
          {
            $group: {
              _id: '$deptDoc._id',
              departmentName: { $first: '$deptDoc.name' },
              departmentCode: { $first: '$deptDoc.code' },
              total: { $sum: 1 },
              credited: { $sum: '$isCredited' },
              present: { $sum: { $cond: [{ $eq: ['$status', 'present'] }, 1, 0] } },
              absent: { $sum: { $cond: [{ $eq: ['$status', 'absent'] }, 1, 0] } },
            },
          },
          { $sort: { departmentName: 1 } },
        ],
        byCourse: [
          {
            $group: {
              _id: '$course',
              courseCode: { $first: '$courseDoc.code' },
              courseName: { $first: '$courseDoc.name' },
              semester: { $first: '$courseDoc.semester' },
              total: { $sum: 1 },
              credited: { $sum: '$isCredited' },
              present: { $sum: { $cond: [{ $eq: ['$status', 'present'] }, 1, 0] } },
              absent: { $sum: { $cond: [{ $eq: ['$status', 'absent'] }, 1, 0] } },
              late: { $sum: { $cond: [{ $eq: ['$status', 'late'] }, 1, 0] } },
              excused: { $sum: { $cond: [{ $eq: ['$status', 'excused'] }, 1, 0] } },
            },
          },
          { $sort: { courseCode: 1 } },
        ],
      },
    },
  ]);

  // Student-wise breakdown with search, sort, pagination (or full export)
  const page = Number(filters.page) || 1;
  const limit = forExport ? EXPORT_ROW_CAP : Number(filters.limit) || 15;
  const skip = forExport ? 0 : (page - 1) * limit;

  const studentPipeline = [
    { $match: match },
    {
      $addFields: {
        isCredited: {
          $cond: [
            {
              $or: [
                { $eq: ['$status', 'present'] },
                { $and: [{ $eq: ['$status', 'late'] }, { $eq: [lateCredit, 1] }] },
                { $and: [{ $eq: ['$status', 'excused'] }, { $eq: [excusedCredit, 1] }] },
              ],
            },
            1,
            0,
          ],
        },
      },
    },
    {
      $group: {
        _id: '$student',
        total: { $sum: 1 },
        credited: { $sum: '$isCredited' },
        present: { $sum: { $cond: [{ $eq: ['$status', 'present'] }, 1, 0] } },
        absent: { $sum: { $cond: [{ $eq: ['$status', 'absent'] }, 1, 0] } },
        late: { $sum: { $cond: [{ $eq: ['$status', 'late'] }, 1, 0] } },
        excused: { $sum: { $cond: [{ $eq: ['$status', 'excused'] }, 1, 0] } },
      },
    },
    {
      $lookup: {
        from: 'users',
        localField: '_id',
        foreignField: '_id',
        as: 'userDoc',
      },
    },
    { $unwind: '$userDoc' },
    {
      $lookup: {
        from: 'studentprofiles',
        localField: '_id',
        foreignField: 'user',
        as: 'profileDoc',
      },
    },
    { $unwind: { path: '$profileDoc', preserveNullAndEmptyArrays: true } },
    {
      $lookup: {
        from: 'departments',
        localField: 'profileDoc.department',
        foreignField: '_id',
        as: 'deptDoc',
      },
    },
    { $unwind: { path: '$deptDoc', preserveNullAndEmptyArrays: true } },
    {
      $project: {
        studentId: '$_id',
        studentName: '$userDoc.name',
        rollNumber: { $ifNull: ['$profileDoc.rollNumber', 'N/A'] },
        departmentCode: { $ifNull: ['$deptDoc.code', 'N/A'] },
        semester: { $ifNull: ['$profileDoc.semester', null] },
        section: { $ifNull: ['$profileDoc.section', 'N/A'] },
        total: 1,
        credited: 1,
        present: 1,
        absent: 1,
        late: 1,
        excused: 1,
        percentage: {
          $cond: [
            { $gt: ['$total', 0] },
            { $round: [{ $multiply: [{ $divide: ['$credited', '$total'] }, 100] }, 2] },
            0,
          ],
        },
      },
    },
  ];

  if (filters.search) {
    const rx = new RegExp(escapeRegex(filters.search), 'i');
    studentPipeline.push({
      $match: {
        $or: [{ studentName: rx }, { rollNumber: rx }, { departmentCode: rx }],
      },
    });
  }

  const sortFieldMap = {
    percentage: 'percentage',
    studentName: 'studentName',
    total: 'total',
    absent: 'absent',
  };
  const sortKey = sortFieldMap[filters.sortBy] || 'percentage';
  const sortDir = filters.sortOrder === 'asc' ? 1 : -1;

  const [studentFacet] = await Attendance.aggregate([
    ...studentPipeline,
    {
      $facet: {
        items: [{ $sort: { [sortKey]: sortDir, studentName: 1 } }, { $skip: skip }, { $limit: limit }],
        meta: [{ $count: 'total' }],
        belowMinimum: [
          { $match: { percentage: { $lt: config.minimumAttendancePercent } } },
          { $count: 'count' },
        ],
      },
    },
  ]);

  const tot = facetResult.totals[0] || {
    total: 0,
    credited: 0,
    present: 0,
    absent: 0,
    late: 0,
    excused: 0,
    qrCount: 0,
    manualCount: 0,
  };

  const withPct = (rows) =>
    rows.map((r) => ({
      ...r,
      percentage: r.total > 0 ? round2((r.credited / r.total) * 100) : null,
    }));

  const studentItems = (studentFacet?.items || []).map((s) => ({
    ...s,
    belowMinimum: s.percentage < config.minimumAttendancePercent,
  }));
  const totalStudentsCount = studentFacet?.meta?.[0]?.total || 0;
  const belowMinimumCount = studentFacet?.belowMinimum?.[0]?.count || 0;

  return {
    reportType: 'attendance',
    generatedAt: new Date().toISOString(),
    minimumAttendancePercent: config.minimumAttendancePercent,
    summary: {
      totalRecords: tot.total,
      creditedAttended: tot.credited,
      overallPercentage: tot.total > 0 ? round2((tot.credited / tot.total) * 100) : null,
      present: tot.present,
      absent: tot.absent,
      late: tot.late,
      excused: tot.excused,
      qrCount: tot.qrCount,
      manualCount: tot.manualCount,
      belowMinimumStudents: belowMinimumCount,
    },
    charts: {
      daily: withPct(facetResult.daily),
      weekly: withPct(facetResult.weekly),
      monthly: withPct(facetResult.monthly),
      byDepartment: withPct(facetResult.byDepartment),
      byCourse: withPct(facetResult.byCourse),
    },
    items: studentItems,
    pagination: buildPaginationMeta(page, limit, totalStudentsCount),
  };
};

// ============================================================================
// C. ACADEMIC PERFORMANCE REPORT (Admin & Faculty)
// ============================================================================
const getAcademicsReport = async (user, filters = {}, { forExport = false } = {}) => {
  if (!['admin', 'faculty'].includes(user.role)) {
    throw ApiError.forbidden('Students should use the My Progress report for published results.');
  }

  const { istStart, istEnd } = parseDateBounds(filters.startDate, filters.endDate);
  const [authorizedCourseIds, filteredStudentIds] = await Promise.all([
    resolveAuthorizedCourseIds(user, filters),
    resolveFilteredStudentIds(filters),
  ]);

  const resultMatch = {};
  if (filters.exam) resultMatch.exam = toObjectId(filters.exam);
  if (authorizedCourseIds !== null) resultMatch.course = { $in: authorizedCourseIds.map(toObjectId) };
  if (filteredStudentIds !== null) resultMatch.student = { $in: filteredStudentIds.map(toObjectId) };

  const basePipeline = [
    { $match: resultMatch },
    {
      $lookup: {
        from: 'exams',
        localField: 'exam',
        foreignField: '_id',
        as: 'examDoc',
      },
    },
    { $unwind: '$examDoc' },
  ];

  if (istStart || istEnd) {
    const dateCond = {};
    if (istStart) dateCond.$gte = istStart;
    if (istEnd) dateCond.$lte = istEnd;
    basePipeline.push({ $match: { 'examDoc.date': dateCond } });
  }

  basePipeline.push(
    {
      $lookup: {
        from: 'courses',
        localField: 'course',
        foreignField: '_id',
        as: 'courseDoc',
      },
    },
    { $unwind: { path: '$courseDoc', preserveNullAndEmptyArrays: true } },
    {
      $lookup: {
        from: 'departments',
        localField: 'examDoc.department',
        foreignField: '_id',
        as: 'deptDoc',
      },
    },
    { $unwind: { path: '$deptDoc', preserveNullAndEmptyArrays: true } },
    {
      $addFields: {
        normalizedPct: {
          $cond: [
            { $gt: ['$examDoc.maxMarks', 0] },
            { $multiply: [{ $divide: ['$marksObtained', '$examDoc.maxMarks'] }, 100] },
            0,
          ],
        },
        passed: {
          $and: [
            { $eq: ['$isAbsent', false] },
            { $gte: ['$marksObtained', '$examDoc.passingMarks'] },
          ],
        },
      },
    }
  );

  const [facet] = await ExamResult.aggregate([
    ...basePipeline,
    {
      $facet: {
        summary: [
          {
            $group: {
              _id: null,
              totalResults: { $sum: 1 },
              publishedCount: { $sum: { $cond: ['$isPublished', 1, 0] } },
              avgPercentage: { $avg: '$normalizedPct' },
              highestPercentage: { $max: '$normalizedPct' },
              lowestPercentage: { $min: '$normalizedPct' },
              passCount: { $sum: { $cond: ['$passed', 1, 0] } },
              absentCount: { $sum: { $cond: ['$isAbsent', 1, 0] } },
            },
          },
        ],
        byExam: [
          {
            $group: {
              _id: '$exam',
              examTitle: { $first: '$examDoc.title' },
              courseCode: { $first: '$courseDoc.code' },
              maxMarks: { $first: '$examDoc.maxMarks' },
              passingMarks: { $first: '$examDoc.passingMarks' },
              totalStudents: { $sum: 1 },
              avgMarks: { $avg: '$marksObtained' },
              avgPercentage: { $avg: '$normalizedPct' },
              highestMarks: { $max: '$marksObtained' },
              lowestMarks: { $min: '$marksObtained' },
              passCount: { $sum: { $cond: ['$passed', 1, 0] } },
            },
          },
          { $sort: { examTitle: 1 } },
        ],
        byCourse: [
          {
            $group: {
              _id: '$course',
              courseCode: { $first: '$courseDoc.code' },
              courseName: { $first: '$courseDoc.name' },
              totalResults: { $sum: 1 },
              avgMarks: { $avg: '$marksObtained' },
              avgPercentage: { $avg: '$normalizedPct' },
              highestMarks: { $max: '$marksObtained' },
              lowestMarks: { $min: '$marksObtained' },
              passCount: { $sum: { $cond: ['$passed', 1, 0] } },
            },
          },
          { $sort: { courseCode: 1 } },
        ],
        gradeDistribution: [
          { $group: { _id: '$grade', count: { $sum: 1 } } },
          { $sort: { _id: 1 } },
        ],
        byDepartment: [
          {
            $group: {
              _id: '$deptDoc._id',
              departmentName: { $first: '$deptDoc.name' },
              departmentCode: { $first: '$deptDoc.code' },
              totalResults: { $sum: 1 },
              avgPercentage: { $avg: '$normalizedPct' },
              passCount: { $sum: { $cond: ['$passed', 1, 0] } },
            },
          },
          { $sort: { departmentName: 1 } },
        ],
        bySemester: [
          {
            $group: {
              _id: '$examDoc.semester',
              totalResults: { $sum: 1 },
              avgPercentage: { $avg: '$normalizedPct' },
              passCount: { $sum: { $cond: ['$passed', 1, 0] } },
            },
          },
          { $sort: { _id: 1 } },
        ],
      },
    },
  ]);

  const page = Number(filters.page) || 1;
  const limit = forExport ? EXPORT_ROW_CAP : Number(filters.limit) || 15;
  const skip = forExport ? 0 : (page - 1) * limit;

  const rowsPipeline = [
    ...basePipeline,
    {
      $lookup: {
        from: 'users',
        localField: 'student',
        foreignField: '_id',
        as: 'studentDoc',
      },
    },
    { $unwind: '$studentDoc' },
    {
      $lookup: {
        from: 'studentprofiles',
        localField: 'student',
        foreignField: 'user',
        as: 'profileDoc',
      },
    },
    { $unwind: { path: '$profileDoc', preserveNullAndEmptyArrays: true } },
    {
      $project: {
        studentName: '$studentDoc.name',
        rollNumber: { $ifNull: ['$profileDoc.rollNumber', 'N/A'] },
        examTitle: '$examDoc.title',
        examDate: '$examDoc.date',
        courseCode: { $ifNull: ['$courseDoc.code', 'N/A'] },
        courseName: { $ifNull: ['$courseDoc.name', 'N/A'] },
        semester: '$examDoc.semester',
        marksObtained: 1,
        maxMarks: '$examDoc.maxMarks',
        percentage: { $round: ['$normalizedPct', 2] },
        grade: 1,
        passed: 1,
        isAbsent: 1,
        isPublished: 1,
      },
    },
  ];

  if (filters.search) {
    const rx = new RegExp(escapeRegex(filters.search), 'i');
    rowsPipeline.push({
      $match: {
        $or: [{ studentName: rx }, { rollNumber: rx }, { examTitle: rx }, { courseCode: rx }],
      },
    });
  }

  const sortFieldMap = {
    percentage: 'percentage',
    marksObtained: 'marksObtained',
    studentName: 'studentName',
    examDate: 'examDate',
  };
  const sortKey = sortFieldMap[filters.sortBy] || 'percentage';
  const sortDir = filters.sortOrder === 'asc' ? 1 : -1;

  const [rowsFacet] = await ExamResult.aggregate([
    ...rowsPipeline,
    {
      $facet: {
        items: [{ $sort: { [sortKey]: sortDir, studentName: 1 } }, { $skip: skip }, { $limit: limit }],
        meta: [{ $count: 'total' }],
      },
    },
  ]);

  const s = facet.summary[0] || {
    totalResults: 0,
    publishedCount: 0,
    avgPercentage: null,
    highestPercentage: null,
    lowestPercentage: null,
    passCount: 0,
    absentCount: 0,
  };

  const formatPerfList = (arr, totalField) =>
    arr.map((r) => ({
      ...r,
      avgMarks: r.avgMarks !== undefined ? round2(r.avgMarks) : undefined,
      avgPercentage: r.avgPercentage !== null && r.avgPercentage !== undefined ? round2(r.avgPercentage) : null,
      passRate: r[totalField] > 0 ? round2((r.passCount / r[totalField]) * 100) : null,
    }));

  return {
    reportType: 'academics',
    generatedAt: new Date().toISOString(),
    summary: {
      totalResults: s.totalResults,
      publishedCount: s.publishedCount,
      unpublishedCount: s.totalResults - s.publishedCount,
      averagePercentage: s.avgPercentage !== null ? round2(s.avgPercentage) : null,
      highestPercentage: s.highestPercentage !== null ? round2(s.highestPercentage) : null,
      lowestPercentage: s.lowestPercentage !== null ? round2(s.lowestPercentage) : null,
      passRate: s.totalResults > 0 ? round2((s.passCount / s.totalResults) * 100) : null,
      failRate:
        s.totalResults > 0 ? round2(((s.totalResults - s.passCount) / s.totalResults) * 100) : null,
      absentCount: s.absentCount,
    },
    charts: {
      byExam: formatPerfList(facet.byExam, 'totalStudents'),
      byCourse: formatPerfList(facet.byCourse, 'totalResults'),
      gradeDistribution: facet.gradeDistribution.map((g) => ({ grade: g._id, count: g.count })),
      byDepartment: formatPerfList(facet.byDepartment, 'totalResults'),
      bySemester: formatPerfList(facet.bySemester, 'totalResults').map((r) => ({
        semester: `Sem ${r._id}`,
        ...r,
      })),
    },
    items: rowsFacet?.items || [],
    pagination: buildPaginationMeta(page, limit, rowsFacet?.meta?.[0]?.total || 0),
  };
};

// ============================================================================
// D. FINANCIAL REPORT (Admin only)
// ============================================================================
const getFeesReport = async (user, filters = {}, { forExport = false } = {}) => {
  if (user.role !== 'admin') {
    throw ApiError.forbidden('Financial reports are restricted to administrators.');
  }

  const { istStart, istEnd } = parseDateBounds(filters.startDate, filters.endDate);
  const filteredStudentIds = await resolveFilteredStudentIds(filters);

  const feeMatch = {};
  if (filteredStudentIds !== null) feeMatch.student = { $in: filteredStudentIds.map(toObjectId) };
  if (filters.semester) feeMatch.semester = filters.semester;
  if (filters.paymentStatus) feeMatch.status = filters.paymentStatus;
  if (istStart || istEnd) {
    feeMatch.dueDate = {};
    if (istStart) feeMatch.dueDate.$gte = istStart;
    if (istEnd) feeMatch.dueDate.$lte = istEnd;
  }

  // Pipeline 1: FeeRecord sums (never unwound over transactions, preventing duplicate totals)
  const [feeFacet] = await FeeRecord.aggregate([
    { $match: feeMatch },
    {
      $lookup: {
        from: 'studentprofiles',
        localField: 'student',
        foreignField: 'user',
        as: 'profileDoc',
      },
    },
    { $unwind: { path: '$profileDoc', preserveNullAndEmptyArrays: true } },
    {
      $lookup: {
        from: 'departments',
        localField: 'profileDoc.department',
        foreignField: '_id',
        as: 'deptDoc',
      },
    },
    { $unwind: { path: '$deptDoc', preserveNullAndEmptyArrays: true } },
    {
      $facet: {
        summary: [
          {
            $group: {
              _id: null,
              totalRecords: { $sum: 1 },
              totalBilled: { $sum: '$totalAmount' },
              totalCollected: { $sum: '$paidAmount' },
              totalOutstanding: { $sum: '$remainingBalance' },
              paidCount: { $sum: { $cond: [{ $eq: ['$status', 'paid'] }, 1, 0] } },
              partialCount: { $sum: { $cond: [{ $eq: ['$status', 'partial'] }, 1, 0] } },
              pendingCount: { $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] } },
              overdueCount: { $sum: { $cond: [{ $eq: ['$status', 'overdue'] }, 1, 0] } },
            },
          },
        ],
        byDepartment: [
          {
            $group: {
              _id: '$deptDoc._id',
              departmentName: { $first: { $ifNull: ['$deptDoc.name', 'Unassigned'] } },
              departmentCode: { $first: { $ifNull: ['$deptDoc.code', 'N/A'] } },
              totalBilled: { $sum: '$totalAmount' },
              totalCollected: { $sum: '$paidAmount' },
              totalOutstanding: { $sum: '$remainingBalance' },
              recordCount: { $sum: 1 },
            },
          },
          { $sort: { totalBilled: -1 } },
        ],
      },
    },
  ]);

  // Pipeline 2: Transaction trends & history (unwound safely without affecting FeeRecord sums)
  const txMatch = {};
  if (filteredStudentIds !== null) txMatch.student = { $in: filteredStudentIds.map(toObjectId) };
  if (filters.semester) txMatch.semester = filters.semester;
  if (filters.paymentStatus) txMatch.status = filters.paymentStatus;

  const txPipeline = [{ $match: txMatch }, { $unwind: '$transactions' }];
  if (istStart || istEnd) {
    const paidCond = {};
    if (istStart) paidCond.$gte = istStart;
    if (istEnd) paidCond.$lte = istEnd;
    txPipeline.push({ $match: { 'transactions.paidAt': paidCond } });
  }

  const [txFacet] = await FeeRecord.aggregate([
    ...txPipeline,
    {
      $facet: {
        monthly: [
          {
            $group: {
              _id: {
                $dateToString: {
                  format: '%Y-%m',
                  date: '$transactions.paidAt',
                  timezone: IST_TIMEZONE,
                },
              },
              collected: { $sum: '$transactions.amount' },
              transactions: { $sum: 1 },
            },
          },
          { $sort: { _id: 1 } },
        ],
        recentTransactions: [
          {
            $lookup: {
              from: 'users',
              localField: 'student',
              foreignField: '_id',
              as: 'studentDoc',
            },
          },
          { $unwind: { path: '$studentDoc', preserveNullAndEmptyArrays: true } },
          {
            $project: {
              feeTitle: '$title',
              studentName: { $ifNull: ['$studentDoc.name', 'Student'] },
              amount: '$transactions.amount',
              method: '$transactions.method',
              referenceId: '$transactions.referenceId',
              paidAt: '$transactions.paidAt',
            },
          },
          { $sort: { paidAt: -1 } },
          { $limit: 25 },
        ],
      },
    },
  ]);

  const page = Number(filters.page) || 1;
  const limit = forExport ? EXPORT_ROW_CAP : Number(filters.limit) || 15;
  const skip = forExport ? 0 : (page - 1) * limit;

  const listPipeline = [
    { $match: feeMatch },
    {
      $lookup: {
        from: 'users',
        localField: 'student',
        foreignField: '_id',
        as: 'studentDoc',
      },
    },
    { $unwind: { path: '$studentDoc', preserveNullAndEmptyArrays: true } },
    {
      $lookup: {
        from: 'studentprofiles',
        localField: 'student',
        foreignField: 'user',
        as: 'profileDoc',
      },
    },
    { $unwind: { path: '$profileDoc', preserveNullAndEmptyArrays: true } },
    {
      $project: {
        studentName: { $ifNull: ['$studentDoc.name', 'Unknown'] },
        rollNumber: { $ifNull: ['$profileDoc.rollNumber', 'N/A'] },
        title: 1,
        category: 1,
        semester: 1,
        totalAmount: 1,
        paidAmount: 1,
        remainingBalance: 1,
        dueDate: 1,
        status: 1,
        transactionCount: { $size: '$transactions' },
      },
    },
  ];

  if (filters.search) {
    const rx = new RegExp(escapeRegex(filters.search), 'i');
    listPipeline.push({
      $match: { $or: [{ studentName: rx }, { rollNumber: rx }, { title: rx }, { category: rx }] },
    });
  }

  const sortFieldMap = {
    dueDate: 'dueDate',
    totalAmount: 'totalAmount',
    remainingBalance: 'remainingBalance',
    studentName: 'studentName',
  };
  const sortKey = sortFieldMap[filters.sortBy] || 'dueDate';
  const sortDir = filters.sortOrder === 'asc' ? 1 : -1;

  const [listFacet] = await FeeRecord.aggregate([
    ...listPipeline,
    {
      $facet: {
        items: [{ $sort: { [sortKey]: sortDir, title: 1 } }, { $skip: skip }, { $limit: limit }],
        meta: [{ $count: 'total' }],
      },
    },
  ]);

  const s = feeFacet.summary[0] || {
    totalRecords: 0,
    totalBilled: 0,
    totalCollected: 0,
    totalOutstanding: 0,
    paidCount: 0,
    partialCount: 0,
    pendingCount: 0,
    overdueCount: 0,
  };

  return {
    reportType: 'fees',
    generatedAt: new Date().toISOString(),
    summary: {
      totalRecords: s.totalRecords,
      totalBilled: round2(s.totalBilled),
      totalCollected: round2(s.totalCollected),
      totalOutstanding: round2(s.totalOutstanding),
      collectionRate: s.totalBilled > 0 ? round2((s.totalCollected / s.totalBilled) * 100) : null,
      paidCount: s.paidCount,
      partialCount: s.partialCount,
      pendingCount: s.pendingCount,
      overdueCount: s.overdueCount,
    },
    charts: {
      monthlyCollections: (txFacet?.monthly || []).map((m) => ({
        month: m._id,
        collected: round2(m.collected),
        transactions: m.transactions,
      })),
      byDepartment: (feeFacet.byDepartment || []).map((d) => ({
        ...d,
        totalBilled: round2(d.totalBilled),
        totalCollected: round2(d.totalCollected),
        totalOutstanding: round2(d.totalOutstanding),
      })),
    },
    recentTransactions: txFacet?.recentTransactions || [],
    items: listFacet?.items || [],
    pagination: buildPaginationMeta(page, limit, listFacet?.meta?.[0]?.total || 0),
  };
};

// ============================================================================
// E. FACULTY REPORT (Admin: all faculty; Faculty: own workload & courses)
// ============================================================================
const getFacultyReport = async (user, filters = {}, { forExport = false } = {}) => {
  if (!['admin', 'faculty'].includes(user.role)) {
    throw ApiError.forbidden('Faculty workload reports are not accessible to students.');
  }

  const facultyMatch = { role: 'faculty', isActive: true };
  if (user.role === 'faculty') {
    facultyMatch._id = toObjectId(user._id);
  }

  const page = Number(filters.page) || 1;
  const limit = forExport ? EXPORT_ROW_CAP : Number(filters.limit) || 15;

  const facultyUsers = await User.find(facultyMatch).select('_id name email').sort({ name: 1 }).lean();
  const facultyIds = facultyUsers.map((u) => u._id);

  const [profiles, courses, slots, attSessions, examStats] = await Promise.all([
    FacultyProfile.find({ user: { $in: facultyIds } })
      .populate('department', 'name code')
      .lean(),
    Course.find({ faculty: { $in: facultyIds }, isActive: true })
      .select('_id code name department faculty semester')
      .lean(),
    TimetableSlot.find({ faculty: { $in: facultyIds }, isActive: true })
      .select('faculty course startMinutes endMinutes dayOfWeek')
      .lean(),
    Attendance.aggregate([
      { $match: { markedBy: { $in: facultyIds } } },
      { $group: { _id: { faculty: '$markedBy', course: '$course', date: '$date' } } },
      { $group: { _id: '$_id.faculty', sessionsRecorded: { $sum: 1 } } },
    ]),
    ExamResult.aggregate([
      {
        $lookup: {
          from: 'exams',
          localField: 'exam',
          foreignField: '_id',
          as: 'examDoc',
        },
      },
      { $unwind: '$examDoc' },
      {
        $group: {
          _id: '$course',
          avgPct: {
            $avg: {
              $cond: [
                { $gt: ['$examDoc.maxMarks', 0] },
                { $multiply: [{ $divide: ['$marksObtained', '$examDoc.maxMarks'] }, 100] },
                0,
              ],
            },
          },
          resultCount: { $sum: 1 },
        },
      },
    ]),
  ]);

  const allCourseIds = courses.map((c) => c._id);
  const studentCountsAgg = await StudentProfile.aggregate([
    { $match: { courses: { $in: allCourseIds } } },
    { $unwind: '$courses' },
    { $match: { courses: { $in: allCourseIds } } },
    { $group: { _id: '$courses', students: { $addToSet: '$user' } } },
    { $project: { studentCount: { $size: '$students' } } },
  ]);

  const profileMap = new Map(profiles.map((p) => [String(p.user), p]));
  const sessionMap = new Map(attSessions.map((a) => [String(a._id), a.sessionsRecorded]));
  const examCourseMap = new Map(examStats.map((e) => [String(e._id), e]));
  const courseStudentMap = new Map(studentCountsAgg.map((c) => [String(c._id), c.studentCount]));

  let rows = facultyUsers.map((u) => {
    const prof = profileMap.get(String(u._id));
    if (filters.department && String(prof?.department?._id) !== String(filters.department)) {
      return null;
    }
    const fCourses = courses.filter((c) => String(c.faculty) === String(u._id));
    const fSlots = slots.filter((s) => String(s.faculty) === String(u._id));
    const weeklyHours = round2(
      fSlots.reduce((sum, s) => sum + Math.max(0, (s.endMinutes - s.startMinutes) / 60), 0)
    );
    const assignedStudents = fCourses.reduce(
      (sum, c) => sum + (courseStudentMap.get(String(c._id)) || 0),
      0
    );

    let totalExamWeight = 0;
    let totalWeightedPct = 0;
    fCourses.forEach((c) => {
      const es = examCourseMap.get(String(c._id));
      if (es && es.resultCount > 0) {
        totalExamWeight += es.resultCount;
        totalWeightedPct += es.avgPct * es.resultCount;
      }
    });

    return {
      facultyId: u._id,
      facultyName: u.name,
      employeeId: prof?.employeeId || 'N/A',
      designation: prof?.designation || 'Faculty',
      departmentName: prof?.department?.name || 'Unassigned',
      departmentCode: prof?.department?.code || 'N/A',
      assignedCourses: fCourses.length,
      courseCodes: fCourses.map((c) => c.code).join(', ') || 'None',
      assignedStudents,
      weeklyTeachingHours: weeklyHours,
      recordedSessions: sessionMap.get(String(u._id)) || 0,
      avgCoursePerformance: totalExamWeight > 0 ? round2(totalWeightedPct / totalExamWeight) : null,
    };
  }).filter(Boolean);

  if (filters.search) {
    const rx = new RegExp(escapeRegex(filters.search), 'i');
    rows = rows.filter(
      (r) => rx.test(r.facultyName) || rx.test(r.employeeId) || rx.test(r.courseCodes)
    );
  }

  const total = rows.length;
  const paged = forExport ? rows.slice(0, EXPORT_ROW_CAP) : rows.slice((page - 1) * limit, page * limit);

  return {
    reportType: 'faculty',
    generatedAt: new Date().toISOString(),
    summary: {
      totalFaculty: total,
      totalAssignedCourses: rows.reduce((s, r) => s + r.assignedCourses, 0),
      totalWeeklyHours: round2(rows.reduce((s, r) => s + r.weeklyTeachingHours, 0)),
      totalRecordedSessions: rows.reduce((s, r) => s + r.recordedSessions, 0),
    },
    charts: {
      workloadByFaculty: rows.slice(0, 15).map((r) => ({
        name: r.facultyName,
        weeklyHours: r.weeklyTeachingHours,
        sessions: r.recordedSessions,
        courses: r.assignedCourses,
      })),
    },
    items: paged,
    pagination: buildPaginationMeta(page, limit, total),
  };
};

// ============================================================================
// F. COMPLAINT REPORT (Admin only)
// ============================================================================
const getComplaintsReport = async (user, filters = {}, { forExport = false } = {}) => {
  if (user.role !== 'admin') {
    throw ApiError.forbidden('Complaint analytics are restricted to administrators.');
  }

  const { istStart, istEnd } = parseDateBounds(filters.startDate, filters.endDate);
  const match = {};
  if (istStart || istEnd) {
    match.createdAt = {};
    if (istStart) match.createdAt.$gte = istStart;
    if (istEnd) match.createdAt.$lte = istEnd;
  }
  if (filters.reportCategory) {
    match.category = filters.reportCategory;
  }
  if (filters.search) {
    const rx = new RegExp(escapeRegex(filters.search), 'i');
    match.$or = [{ ticketNo: rx }, { subject: rx }, { category: rx }];
  }

  const page = Number(filters.page) || 1;
  const limit = forExport ? EXPORT_ROW_CAP : Number(filters.limit) || 15;
  const skip = forExport ? 0 : (page - 1) * limit;

  const [facet] = await Complaint.aggregate([
    { $match: match },
    {
      $addFields: {
        resolutionHours: {
          $cond: [
            { $and: [{ $ne: ['$resolvedAt', null] }, { $gte: ['$resolvedAt', '$createdAt'] }] },
            { $divide: [{ $subtract: ['$resolvedAt', '$createdAt'] }, 3600000] },
            null,
          ],
        },
      },
    },
    {
      $facet: {
        summary: [
          {
            $group: {
              _id: null,
              total: { $sum: 1 },
              pending: { $sum: { $cond: [{ $eq: ['$status', 'Pending'] }, 1, 0] } },
              inProgress: { $sum: { $cond: [{ $eq: ['$status', 'In Progress'] }, 1, 0] } },
              resolved: { $sum: { $cond: [{ $eq: ['$status', 'Resolved'] }, 1, 0] } },
              rejected: { $sum: { $cond: [{ $eq: ['$status', 'Rejected'] }, 1, 0] } },
              avgResolutionHours: { $avg: '$resolutionHours' },
            },
          },
        ],
        byCategory: [
          {
            $group: {
              _id: '$category',
              count: { $sum: 1 },
              resolved: { $sum: { $cond: [{ $eq: ['$status', 'Resolved'] }, 1, 0] } },
            },
          },
          { $sort: { count: -1 } },
        ],
        items: [
          { $sort: { createdAt: -1 } },
          { $skip: skip },
          { $limit: limit },
          {
            $lookup: {
              from: 'users',
              localField: 'submittedBy',
              foreignField: '_id',
              as: 'submitter',
            },
          },
          { $unwind: { path: '$submitter', preserveNullAndEmptyArrays: true } },
          {
            $project: {
              ticketNo: 1,
              subject: 1,
              category: 1,
              priority: 1,
              status: 1,
              submitterName: { $ifNull: ['$submitter.name', 'User'] },
              createdAt: 1,
              resolvedAt: 1,
              resolutionHours: { $round: ['$resolutionHours', 1] },
            },
          },
        ],
        meta: [{ $count: 'total' }],
      },
    },
  ]);

  const s = facet.summary[0] || {
    total: 0,
    pending: 0,
    inProgress: 0,
    resolved: 0,
    rejected: 0,
    avgResolutionHours: null,
  };

  return {
    reportType: 'complaints',
    generatedAt: new Date().toISOString(),
    summary: {
      totalComplaints: s.total,
      pending: s.pending,
      inProgress: s.inProgress,
      resolved: s.resolved,
      rejected: s.rejected,
      avgResolutionHours: s.avgResolutionHours !== null ? round2(s.avgResolutionHours) : null,
    },
    charts: {
      byCategory: (facet.byCategory || []).map((c) => ({
        category: c._id,
        count: c.count,
        resolved: c.resolved,
      })),
    },
    items: facet.items || [],
    pagination: buildPaginationMeta(page, limit, facet.meta?.[0]?.total || 0),
  };
};

// ============================================================================
// G. CREDENTIAL REPORT (Admin only)
// ============================================================================
const getCredentialsReport = async (user, filters = {}, { forExport = false } = {}) => {
  if (user.role !== 'admin') {
    throw ApiError.forbidden('Credential analytics are restricted to administrators.');
  }

  const { istStart, istEnd } = parseDateBounds(filters.startDate, filters.endDate);
  const now = new Date();
  const dateFilter = {};
  if (istStart || istEnd) {
    if (istStart) dateFilter.$gte = istStart;
    if (istEnd) dateFilter.$lte = istEnd;
  }

  const idMatch = Object.keys(dateFilter).length ? { issuedAt: dateFilter } : {};
  const reqMatch = Object.keys(dateFilter).length ? { createdAt: dateFilter } : {};
  const certMatch = Object.keys(dateFilter).length ? { issuedAt: dateFilter } : {};

  const page = Number(filters.page) || 1;
  const limit = forExport ? EXPORT_ROW_CAP : Number(filters.limit) || 15;
  const skip = forExport ? 0 : (page - 1) * limit;

  const [idFacet, reqAgg, certFacet] = await Promise.all([
    DigitalIdentity.aggregate([
      { $match: idMatch },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          active: {
            $sum: {
              $cond: [{ $and: [{ $eq: ['$status', 'active'] }, { $gt: ['$expiresAt', now] }] }, 1, 0],
            },
          },
          expired: {
            $sum: {
              $cond: [
                {
                  $or: [
                    { $eq: ['$status', 'expired'] },
                    { $and: [{ $eq: ['$status', 'active'] }, { $lte: ['$expiresAt', now] }] },
                  ],
                },
                1,
                0,
              ],
            },
          },
          revoked: { $sum: { $cond: [{ $eq: ['$status', 'revoked'] }, 1, 0] } },
          superseded: { $sum: { $cond: [{ $eq: ['$status', 'superseded'] }, 1, 0] } },
        },
      },
    ]),
    CertificateRequest.aggregate([
      { $match: reqMatch },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    IssuedCertificate.aggregate([
      { $match: certMatch },
      {
        $lookup: {
          from: 'users',
          localField: 'student',
          foreignField: '_id',
          as: 'studentUser',
        },
      },
      { $unwind: { path: '$studentUser', preserveNullAndEmptyArrays: true } },
      {
        $addFields: {
          resolvedStudentName: {
            $ifNull: [
              '$snapshot.recipientName',
              { $ifNull: ['$snapshot.studentName', { $ifNull: ['$studentUser.name', 'N/A'] }] },
            ],
          },
          isExpiredCert: {
            $or: [
              { $eq: ['$status', 'expired'] },
              {
                $and: [
                  { $eq: ['$status', 'valid'] },
                  { $ne: ['$expiresAt', null] },
                  { $lte: ['$expiresAt', now] },
                ],
              },
            ],
          },
        },
      },
      ...(filters.search
        ? [
            {
              $match: {
                $or: [
                  { certificateNumber: new RegExp(escapeRegex(filters.search), 'i') },
                  { resolvedStudentName: new RegExp(escapeRegex(filters.search), 'i') },
                  { 'snapshot.registrationNo': new RegExp(escapeRegex(filters.search), 'i') },
                  { 'snapshot.title': new RegExp(escapeRegex(filters.search), 'i') },
                ],
              },
            },
          ]
        : []),
      {
        $facet: {
          summary: [
            {
              $group: {
                _id: null,
                total: { $sum: 1 },
                valid: {
                  $sum: {
                    $cond: [
                      { $and: [{ $eq: ['$status', 'valid'] }, { $eq: ['$isExpiredCert', false] }] },
                      1,
                      0,
                    ],
                  },
                },
                expired: { $sum: { $cond: ['$isExpiredCert', 1, 0] } },
                revoked: { $sum: { $cond: [{ $eq: ['$status', 'revoked'] }, 1, 0] } },
              },
            },
          ],
          byCategory: [
            { $group: { _id: '$snapshot.category', count: { $sum: 1 } } },
            { $sort: { count: -1 } },
          ],
          items: [
            { $sort: { issuedAt: -1 } },
            { $skip: skip },
            { $limit: limit },
            {
              $project: {
                certificateNumber: 1,
                studentName: '$resolvedStudentName',
                registrationNo: '$snapshot.registrationNo',
                title: '$snapshot.title',
                category: '$snapshot.category',
                status: { $cond: ['$isExpiredCert', 'expired', '$status'] },
                issuedAt: 1,
              },
            },
          ],
          meta: [{ $count: 'total' }],
        },
      },
    ]),
  ]);

  const idSum = idFacet[0] || { total: 0, active: 0, expired: 0, revoked: 0, superseded: 0 };
  const reqMap = reqAgg.reduce((acc, r) => {
    acc[r._id] = r.count;
    return acc;
  }, {});
  const totalRequests = Object.values(reqMap).reduce((s, v) => s + v, 0);
  const certSum = certFacet[0]?.summary?.[0] || { total: 0, valid: 0, expired: 0, revoked: 0 };

  return {
    reportType: 'credentials',
    generatedAt: new Date().toISOString(),
    summary: {
      digitalIdsTotal: idSum.total,
      digitalIdsActive: idSum.active,
      digitalIdsExpired: idSum.expired,
      digitalIdsRevoked: idSum.revoked,
      certificateRequestsTotal: totalRequests,
      certificateRequestsPending: (reqMap.pending || 0) + (reqMap.under_review || 0),
      certificateRequestsApproved: reqMap.approved || 0,
      certificateRequestsRejected: reqMap.rejected || 0,
      certificatesIssued: certSum.total,
      certificatesValid: certSum.valid,
      certificatesExpired: certSum.expired,
      certificatesRevoked: certSum.revoked,
    },
    charts: {
      certificatesByCategory: (certFacet[0]?.byCategory || []).map((c) => ({
        category: c._id || 'custom',
        count: c.count,
      })),
    },
    items: certFacet[0]?.items || [],
    pagination: buildPaginationMeta(page, limit, certFacet[0]?.meta?.[0]?.total || 0),
  };
};

// ============================================================================
// H. STUDENT PERSONAL PROGRESS REPORT (Student only — strictly own data)
// ============================================================================
const getMyProgressReport = async (user, filters = {}) => {
  if (user.role !== 'student') {
    throw ApiError.forbidden('The personal progress report is only available to students.');
  }

  const config = await getAcademicConfig();
  const { utcDayStart, utcDayEnd } = parseDateBounds(filters.startDate, filters.endDate);
  const studentId = toObjectId(user._id);

  const profile = await StudentProfile.findOne({ user: studentId })
    .populate('department', 'name code')
    .populate('courses', 'code name semester credits')
    .lean();

  const attMatch = { student: studentId };
  if (filters.course) attMatch.course = toObjectId(filters.course);
  if (utcDayStart || utcDayEnd) {
    attMatch.date = {};
    if (utcDayStart) attMatch.date.$gte = utcDayStart;
    if (utcDayEnd) attMatch.date.$lte = utcDayEnd;
  }

  const lateCredit = config.countLateAsAttended ? 1 : 0;
  const excusedCredit = config.countExcusedAsAttended ? 1 : 0;

  const [attFacet, publishedResults, fees, certificates] = await Promise.all([
    Attendance.aggregate([
      { $match: attMatch },
      {
        $lookup: {
          from: 'courses',
          localField: 'course',
          foreignField: '_id',
          as: 'courseDoc',
        },
      },
      { $unwind: { path: '$courseDoc', preserveNullAndEmptyArrays: true } },
      {
        $addFields: {
          isCredited: {
            $cond: [
              {
                $or: [
                  { $eq: ['$status', 'present'] },
                  { $and: [{ $eq: ['$status', 'late'] }, { $eq: [lateCredit, 1] }] },
                  { $and: [{ $eq: ['$status', 'excused'] }, { $eq: [excusedCredit, 1] }] },
                ],
              },
              1,
              0,
            ],
          },
        },
      },
      {
        $facet: {
          summary: [
            {
              $group: {
                _id: null,
                total: { $sum: 1 },
                credited: { $sum: '$isCredited' },
                present: { $sum: { $cond: [{ $eq: ['$status', 'present'] }, 1, 0] } },
                absent: { $sum: { $cond: [{ $eq: ['$status', 'absent'] }, 1, 0] } },
                late: { $sum: { $cond: [{ $eq: ['$status', 'late'] }, 1, 0] } },
                excused: { $sum: { $cond: [{ $eq: ['$status', 'excused'] }, 1, 0] } },
              },
            },
          ],
          byCourse: [
            {
              $group: {
                _id: '$course',
                courseCode: { $first: '$courseDoc.code' },
                courseName: { $first: '$courseDoc.name' },
                total: { $sum: 1 },
                credited: { $sum: '$isCredited' },
                present: { $sum: { $cond: [{ $eq: ['$status', 'present'] }, 1, 0] } },
                absent: { $sum: { $cond: [{ $eq: ['$status', 'absent'] }, 1, 0] } },
                late: { $sum: { $cond: [{ $eq: ['$status', 'late'] }, 1, 0] } },
                excused: { $sum: { $cond: [{ $eq: ['$status', 'excused'] }, 1, 0] } },
              },
            },
            { $sort: { courseCode: 1 } },
          ],
          monthly: [
            {
              $group: {
                _id: { $dateToString: { format: '%Y-%m', date: '$date' } },
                total: { $sum: 1 },
                credited: { $sum: '$isCredited' },
                present: { $sum: { $cond: [{ $eq: ['$status', 'present'] }, 1, 0] } },
                absent: { $sum: { $cond: [{ $eq: ['$status', 'absent'] }, 1, 0] } },
              },
            },
            { $sort: { _id: 1 } },
          ],
        },
      },
    ]),
    // Strictly published examination results only
    ExamResult.find({ student: studentId, isPublished: true })
      .populate('exam', 'title type date maxMarks passingMarks semester')
      .populate('course', 'code name')
      .sort({ createdAt: -1 })
      .lean(),
    FeeRecord.find({ student: studentId }).sort({ dueDate: -1 }).lean(),
    IssuedCertificate.find({ student: studentId })
      .select('certificateNumber verificationId snapshot status issuedAt')
      .sort({ issuedAt: -1 })
      .lean(),
  ]);

  const attSum = attFacet[0]?.summary?.[0] || {
    total: 0,
    credited: 0,
    present: 0,
    absent: 0,
    late: 0,
    excused: 0,
  };

  const targetPercent = filters.targetPercent || config.minimumAttendancePercent;
  const attendancePlanner = calculateAttendanceRecovery({
    attended: attSum.credited,
    total: attSum.total,
    targetPercent,
    remainingScheduledClasses: filters.remainingClasses ?? null,
  });

  const formattedResults = publishedResults
    .filter((r) => r.exam)
    .map((r) => {
      const pct = r.exam.maxMarks > 0 ? round2((r.marksObtained / r.exam.maxMarks) * 100) : 0;
      const passed = !r.isAbsent && r.marksObtained >= r.exam.passingMarks;
      return {
        examTitle: r.exam.title,
        examType: r.exam.type,
        examDate: r.exam.date,
        semester: r.exam.semester,
        courseCode: r.course?.code || 'N/A',
        courseName: r.course?.name || 'N/A',
        marksObtained: r.marksObtained,
        maxMarks: r.exam.maxMarks,
        percentage: pct,
        grade: r.grade,
        passed,
        isAbsent: r.isAbsent,
      };
    });

  const avgExamPct =
    formattedResults.length > 0
      ? round2(formattedResults.reduce((s, r) => s + r.percentage, 0) / formattedResults.length)
      : null;

  const feeSummary = fees.reduce(
    (acc, f) => {
      acc.totalBilled = round2(acc.totalBilled + f.totalAmount);
      acc.totalPaid = round2(acc.totalPaid + f.paidAmount);
      acc.totalRemaining = round2(acc.totalRemaining + f.remainingBalance);
      return acc;
    },
    { totalBilled: 0, totalPaid: 0, totalRemaining: 0 }
  );

  const paymentHistory = fees.flatMap((f) =>
    (f.transactions || []).map((t) => ({
      feeTitle: f.title,
      amount: t.amount,
      method: t.method,
      referenceId: t.referenceId,
      paidAt: t.paidAt,
    }))
  );

  return {
    reportType: 'my-progress',
    generatedAt: new Date().toISOString(),
    student: {
      name: user.name,
      rollNumber: profile?.rollNumber || 'N/A',
      enrollmentNo: profile?.enrollmentNo || 'N/A',
      departmentName: profile?.department?.name || 'Unassigned',
      departmentCode: profile?.department?.code || 'N/A',
      semester: profile?.semester || 1,
      section: profile?.section || 'A',
      batchYear: profile?.batchYear || null,
    },
    summary: {
      attendancePercentage: attSum.total > 0 ? round2((attSum.credited / attSum.total) * 100) : null,
      totalClasses: attSum.total,
      creditedAttended: attSum.credited,
      present: attSum.present,
      absent: attSum.absent,
      late: attSum.late,
      excused: attSum.excused,
      minimumAttendancePercent: config.minimumAttendancePercent,
      publishedExamsCount: formattedResults.length,
      averageExamPercentage: avgExamPct,
      totalBilledFees: feeSummary.totalBilled,
      totalPaidFees: feeSummary.totalPaid,
      outstandingFees: feeSummary.totalRemaining,
      certificatesCount: certificates.length,
    },
    attendancePlanner: {
      ...attendancePlanner,
      isHypothetical: true,
      disclaimer:
        'Hypothetical planning projection based on current recorded attendance and institution policy.',
    },
    charts: {
      byCourse: (attFacet[0]?.byCourse || []).map((c) => ({
        ...c,
        percentage: c.total > 0 ? round2((c.credited / c.total) * 100) : null,
      })),
      monthlyAttendance: (attFacet[0]?.monthly || []).map((m) => ({
        month: m._id,
        total: m.total,
        credited: m.credited,
        percentage: m.total > 0 ? round2((m.credited / m.total) * 100) : null,
      })),
    },
    publishedResults: formattedResults,
    feeRecords: fees.map((f) => ({
      title: f.title,
      category: f.category,
      semester: f.semester,
      totalAmount: f.totalAmount,
      paidAmount: f.paidAmount,
      remainingBalance: f.remainingBalance,
      dueDate: f.dueDate,
      status: f.status,
    })),
    paymentHistory,
    certificates: certificates.map((c) => ({
      certificateNumber: c.certificateNumber,
      title: c.snapshot?.title,
      category: c.snapshot?.category,
      status: c.status,
      issuedAt: c.issuedAt,
    })),
  };
};

module.exports = {
  getReportFilterOptions,
  getOverviewReport,
  getAttendanceReport,
  getAcademicsReport,
  getFeesReport,
  getFacultyReport,
  getComplaintsReport,
  getCredentialsReport,
  getMyProgressReport,
};
