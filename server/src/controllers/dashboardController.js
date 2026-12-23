const User = require('../models/User');
const Department = require('../models/Department');
const Course = require('../models/Course');
const StudentProfile = require('../models/StudentProfile');
const FacultyProfile = require('../models/FacultyProfile');
const Attendance = require('../models/Attendance');
const TimetableSlot = require('../models/TimetableSlot');
const Exam = require('../models/Exam');
const ExamResult = require('../models/ExamResult');
const FeeRecord = require('../models/FeeRecord');
const Notice = require('../models/Notice');
const Event = require('../models/Event');
const Complaint = require('../models/Complaint');
const asyncHandler = require('../utils/asyncHandler');

const computeAttendanceStats = async (match = {}) => {
  const [row] = await Attendance.aggregate([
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
  ]);

  const raw = row || { total: 0, present: 0, absent: 0, late: 0, excused: 0 };
  const attendancePercentage =
    raw.total > 0
      ? Math.round(((raw.present + raw.late + raw.excused) / raw.total) * 10000) / 100
      : 0;

  return {
    total: raw.total,
    present: raw.present,
    absent: raw.absent,
    late: raw.late,
    excused: raw.excused,
    attendancePercentage,
  };
};

const computeFeeStats = async (match = {}) => {
  const [row] = await FeeRecord.aggregate([
    { $match: match },
    {
      $group: {
        _id: null,
        totalRecords: { $sum: 1 },
        totalBilled: { $sum: '$totalAmount' },
        totalCollected: { $sum: '$paidAmount' },
        totalPending: { $sum: '$remainingBalance' },
        paidCount: { $sum: { $cond: [{ $eq: ['$status', 'paid'] }, 1, 0] } },
        partialCount: { $sum: { $cond: [{ $eq: ['$status', 'partial'] }, 1, 0] } },
        pendingCount: { $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] } },
        overdueCount: { $sum: { $cond: [{ $eq: ['$status', 'overdue'] }, 1, 0] } },
      },
    },
  ]);

  const raw = row || {
    totalRecords: 0,
    totalBilled: 0,
    totalCollected: 0,
    totalPending: 0,
    paidCount: 0,
    partialCount: 0,
    pendingCount: 0,
    overdueCount: 0,
  };

  return {
    totalRecords: raw.totalRecords,
    totalBilled: FeeRecord.round2(raw.totalBilled),
    totalCollected: FeeRecord.round2(raw.totalCollected),
    totalPending: FeeRecord.round2(raw.totalPending),
    paidCount: raw.paidCount,
    partialCount: raw.partialCount,
    pendingCount: raw.pendingCount,
    overdueCount: raw.overdueCount,
  };
};

const computeComplaintStats = async (match = {}) => {
  const rows = await Complaint.aggregate([
    { $match: match },
    { $group: { _id: '$status', count: { $sum: 1 } } },
  ]);

  const byStatus = {
    Pending: 0,
    'In Progress': 0,
    Resolved: 0,
    Rejected: 0,
  };

  let total = 0;
  for (const r of rows) {
    if (r._id in byStatus) byStatus[r._id] = r.count;
    total += r.count;
  }

  return { total, byStatus };
};

const getVisibleNotices = async (role, departmentId, limit = 5) => {
  const now = new Date();
  const filter = {
    isPublished: true,
    targetRoles: role,
    $or: [{ expiresAt: null }, { expiresAt: { $gte: now } }],
  };
  if (role !== 'admin') {
    filter.$and = [
      { $or: [{ department: null }, ...(departmentId ? [{ department: departmentId }] : [])] },
    ];
  }
  return Notice.find(filter)
    .populate('department', 'name code')
    .sort('-isPinned -publishedAt -createdAt')
    .limit(limit);
};

/**
 * GET /api/v1/dashboard/admin
 */
const getAdminDashboard = asyncHandler(async (_req, res) => {
  const now = new Date();

  const [
    totalStudents,
    totalFaculty,
    totalCourses,
    totalDepartments,
    totalUsers,
    attendanceStats,
    feeStats,
    complaintStats,
    upcomingExams,
    upcomingEvents,
    recentNotices,
    departmentDistribution,
    monthlyFeeCollection,
  ] = await Promise.all([
    StudentProfile.countDocuments(),
    FacultyProfile.countDocuments(),
    Course.countDocuments({ isActive: true }),
    Department.countDocuments({ isActive: true }),
    User.countDocuments(),
    computeAttendanceStats(),
    computeFeeStats(),
    computeComplaintStats(),
    Exam.find({ date: { $gte: now }, status: { $ne: 'published' } })
      .populate('course', 'code name')
      .populate('department', 'code name')
      .sort('date')
      .limit(5),
    Event.find({ date: { $gte: now }, status: 'published' })
      .select('title category location date startTime organizer capacity registeredUsers')
      .sort('date')
      .limit(5),
    Notice.find()
      .populate('department', 'name code')
      .sort('-isPinned -createdAt')
      .limit(5),
    StudentProfile.aggregate([
      { $match: { department: { $ne: null } } },
      { $group: { _id: '$department', students: { $sum: 1 } } },
      {
        $lookup: {
          from: 'departments',
          localField: '_id',
          foreignField: '_id',
          as: 'dept',
        },
      },
      {
        $project: {
          _id: 0,
          departmentId: '$_id',
          code: { $arrayElemAt: ['$dept.code', 0] },
          name: { $arrayElemAt: ['$dept.name', 0] },
          students: 1,
        },
      },
      { $sort: { students: -1 } },
    ]),
    FeeRecord.aggregate([
      { $unwind: '$transactions' },
      {
        $group: {
          _id: {
            year: { $year: '$transactions.paidAt' },
            month: { $month: '$transactions.paidAt' },
          },
          collected: { $sum: '$transactions.amount' },
          count: { $sum: 1 },
        },
      },
      { $sort: { '_id.year': -1, '_id.month': -1 } },
      { $limit: 6 },
      {
        $project: {
          _id: 0,
          year: '$_id.year',
          month: '$_id.month',
          collected: { $round: ['$collected', 2] },
          count: 1,
        },
      },
    ]),
  ]);

  return res.status(200).json({
    success: true,
    data: {
      totals: {
        students: totalStudents,
        faculty: totalFaculty,
        courses: totalCourses,
        departments: totalDepartments,
        users: totalUsers,
      },
      attendanceStats,
      feeStats,
      complaintStats,
      upcomingExams,
      upcomingEvents: upcomingEvents.map((e) => ({
        ...e.toJSON(),
        attendeeCount: e.registeredUsers?.length || 0,
      })),
      recentNotices,
      departmentDistribution,
      monthlyFeeCollection: monthlyFeeCollection.reverse(),
    },
  });
});

/**
 * GET /api/v1/dashboard/faculty
 */
const getFacultyDashboard = asyncHandler(async (req, res) => {
  const now = new Date();
  const profile = await FacultyProfile.findOne({ user: req.user._id }).populate(
    'department',
    'name code building'
  );

  const assignedCourses = await Course.find({ faculty: req.user._id, isActive: true })
    .populate('department', 'name code')
    .sort('semester code');

  const courseIds = assignedCourses.map((c) => c._id);
  const deptSemPairs = assignedCourses.map((c) => ({
    department: c.department._id || c.department,
    semester: c.semester,
  }));

  const [
    assignedStudentCount,
    attendanceSummary,
    courseAttendanceBreakdown,
    upcomingTimetable,
    upcomingExams,
    recentNotices,
    upcomingEvents,
    complaintSummary,
  ] = await Promise.all([
    courseIds.length > 0
      ? StudentProfile.countDocuments({
          $or: [{ courses: { $in: courseIds } }, ...deptSemPairs],
        })
      : 0,
    courseIds.length > 0
      ? computeAttendanceStats({ course: { $in: courseIds } })
      : { total: 0, present: 0, absent: 0, late: 0, excused: 0, attendancePercentage: 0 },
    courseIds.length > 0
      ? Attendance.aggregate([
          { $match: { course: { $in: courseIds } } },
          {
            $group: {
              _id: '$course',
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
              localField: '_id',
              foreignField: '_id',
              as: 'course',
            },
          },
          {
            $project: {
              _id: 0,
              courseId: '$_id',
              code: { $arrayElemAt: ['$course.code', 0] },
              name: { $arrayElemAt: ['$course.name', 0] },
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
        ])
      : [],
    TimetableSlot.find({ faculty: req.user._id, isActive: true })
      .populate('course', 'code name')
      .populate('department', 'code name')
      .sort('dayOfWeek startMinutes')
      .limit(12),
    courseIds.length > 0
      ? Exam.find({ course: { $in: courseIds }, date: { $gte: now } })
          .populate('course', 'code name')
          .sort('date')
          .limit(5)
      : [],
    getVisibleNotices('faculty', profile?.department?._id || profile?.department, 5),
    Event.find({ date: { $gte: now }, status: 'published' })
      .select('title category location date startTime organizer capacity registeredUsers')
      .sort('date')
      .limit(5),
    computeComplaintStats({ submittedBy: req.user._id }),
  ]);

  return res.status(200).json({
    success: true,
    data: {
      profile,
      assignedCourses,
      assignedStudentCount,
      attendanceSummary,
      courseAttendanceBreakdown,
      upcomingTimetable,
      upcomingExams,
      recentNotices,
      upcomingEvents: upcomingEvents.map((e) => ({
        ...e.toJSON(),
        attendeeCount: e.registeredUsers?.length || 0,
        isRegistered: e.registeredUsers?.some((id) => String(id) === String(req.user._id)) || false,
        registeredUsers: undefined,
      })),
      complaintSummary,
    },
  });
});

/**
 * GET /api/v1/dashboard/student
 */
const getStudentDashboard = asyncHandler(async (req, res) => {
  const now = new Date();
  const profile = await StudentProfile.findOne({ user: req.user._id })
    .populate('department', 'name code building')
    .populate('courses', 'code name semester credits');

  const deptId = profile?.department?._id || profile?.department || null;

  const examScopeOr = [];
  if (profile?.courses?.length > 0) {
    examScopeOr.push({ course: { $in: profile.courses.map((c) => c._id || c) } });
  }
  if (deptId) {
    examScopeOr.push({
      department: deptId,
      semester: profile.semester,
      section: { $in: ['ALL', profile.section] },
    });
  }

  const [
    attendanceSummary,
    attendanceByCourse,
    feeSummary,
    upcomingExams,
    recentResults,
    myTimetable,
    recentNotices,
    upcomingEvents,
    complaintSummary,
  ] = await Promise.all([
    computeAttendanceStats({ student: req.user._id }),
    Attendance.aggregate([
      { $match: { student: req.user._id } },
      {
        $group: {
          _id: '$course',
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
          localField: '_id',
          foreignField: '_id',
          as: 'course',
        },
      },
      {
        $project: {
          _id: 0,
          courseId: '$_id',
          code: { $arrayElemAt: ['$course.code', 0] },
          name: { $arrayElemAt: ['$course.name', 0] },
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
    ]),
    computeFeeStats({ student: req.user._id }),
    examScopeOr.length > 0
      ? Exam.find({ date: { $gte: now }, $or: examScopeOr })
          .populate('course', 'code name')
          .sort('date')
          .limit(5)
      : [],
    ExamResult.find({ student: req.user._id, isPublished: true })
      .populate('exam', 'title type maxMarks passingMarks date')
      .populate('course', 'code name')
      .sort('-publishedAt -createdAt')
      .limit(6),
    deptId
      ? TimetableSlot.find({
          department: deptId,
          semester: profile.semester,
          section: profile.section,
          isActive: true,
        })
          .populate('course', 'code name')
          .populate('faculty', 'name email')
          .sort('dayOfWeek startMinutes')
      : [],
    getVisibleNotices('student', deptId, 5),
    Event.find({ date: { $gte: now }, status: 'published' })
      .select('title category location date startTime organizer capacity registeredUsers')
      .sort('date')
      .limit(5),
    computeComplaintStats({ submittedBy: req.user._id }),
  ]);

  let totalObtained = 0;
  let totalMax = 0;
  for (const r of recentResults) {
    if (r.exam?.maxMarks) {
      totalMax += r.exam.maxMarks;
      if (!r.isAbsent) totalObtained += r.marksObtained;
    }
  }
  const averageResultPercentage =
    totalMax > 0 ? Math.round((totalObtained / totalMax) * 10000) / 100 : 0;

  return res.status(200).json({
    success: true,
    data: {
      profile,
      attendanceSummary,
      attendanceByCourse,
      feeSummary,
      upcomingExams,
      recentResults,
      averageResultPercentage,
      myTimetable,
      recentNotices,
      upcomingEvents: upcomingEvents.map((e) => ({
        ...e.toJSON(),
        attendeeCount: e.registeredUsers?.length || 0,
        isRegistered: e.registeredUsers?.some((id) => String(id) === String(req.user._id)) || false,
        registeredUsers: undefined,
      })),
      complaintSummary,
    },
  });
});

module.exports = {
  getAdminDashboard,
  getFacultyDashboard,
  getStudentDashboard,
};
