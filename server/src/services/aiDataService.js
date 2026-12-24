const Attendance = require('../models/Attendance');
const Course = require('../models/Course');
const Department = require('../models/Department');
const StudentProfile = require('../models/StudentProfile');
const FacultyProfile = require('../models/FacultyProfile');
const TimetableSlot = require('../models/TimetableSlot');
const Exam = require('../models/Exam');
const ExamResult = require('../models/ExamResult');
const FeeRecord = require('../models/FeeRecord');
const Notice = require('../models/Notice');
const Event = require('../models/Event');
const Complaint = require('../models/Complaint');
const User = require('../models/User');
const {
  getStudentIntelligence,
  getFacultyIntelligence,
  getAdminIntelligence,
} = require('./academicIntelligenceService');

const DAYS_ORDERED = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

const computeNextClass = (slots) => {
  if (!slots || slots.length === 0) return null;
  const now = new Date();
  const todayIdx = now.getDay();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  for (let offset = 0; offset < 7; offset += 1) {
    const dayName = DAYS_ORDERED[(todayIdx + offset) % 7];
    if (dayName === 'sunday') continue;
    const daySlots = slots
      .filter((s) => s.dayOfWeek === dayName)
      .sort((a, b) => a.startMinutes - b.startMinutes);

    for (const slot of daySlots) {
      if (offset === 0 && slot.startMinutes <= nowMinutes) continue;
      return {
        dayOfWeek: slot.dayOfWeek,
        startTime: slot.startTime,
        endTime: slot.endTime,
        room: slot.room,
        type: slot.type,
        courseCode: slot.course?.code || '',
        courseName: slot.course?.name || '',
        facultyName: slot.faculty?.name || undefined,
      };
    }
  }
  return null;
};

const getVisibleNoticesAndEvents = async (role, departmentId) => {
  const now = new Date();
  const noticeFilter = {
    isPublished: true,
    targetRoles: role,
    $or: [{ expiresAt: null }, { expiresAt: { $gte: now } }],
  };
  if (role !== 'admin') {
    noticeFilter.$and = [
      { $or: [{ department: null }, ...(departmentId ? [{ department: departmentId }] : [])] },
    ];
  }

  const [notices, events] = await Promise.all([
    Notice.find(noticeFilter)
      .select('title description category priority isPinned publishedAt')
      .sort('-isPinned -publishedAt -createdAt')
      .limit(6),
    Event.find({ status: 'published', date: { $gte: now } })
      .select('title category location date startTime organizer capacity registeredUsers')
      .sort('date')
      .limit(6),
  ]);

  return {
    notices: notices.map((n) => ({
      title: n.title,
      category: n.category,
      priority: n.priority,
      isPinned: n.isPinned,
      publishedAt: n.publishedAt,
      description: n.description.slice(0, 180),
    })),
    events: events.map((e) => ({
      title: e.title,
      category: e.category,
      location: e.location,
      date: e.date,
      startTime: e.startTime,
      organizer: e.organizer,
      attendeeCount: e.registeredUsers?.length || 0,
      capacity: e.capacity,
    })),
  };
};

const getStudentContext = async (user, intents) => {
  const profile = await StudentProfile.findOne({ user: user._id })
    .populate('department', 'name code')
    .populate('courses', 'code name semester credits faculty');

  const deptId = profile?.department?._id || profile?.department || null;
  const ctx = {
    role: 'student',
    student: {
      name: user.name,
      rollNumber: profile?.rollNumber || 'N/A',
      semester: profile?.semester || 1,
      section: profile?.section || 'A',
      department: profile?.department?.name || 'General',
    },
  };

  if (intents.has('attendance') || intents.has('overview')) {
    const [overall, byCourse] = await Promise.all([
      Attendance.aggregate([
        { $match: { student: user._id } },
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
        { $match: { student: user._id } },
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
        { $lookup: { from: 'courses', localField: '_id', foreignField: '_id', as: 'c' } },
        {
          $project: {
            _id: 0,
            code: { $arrayElemAt: ['$c.code', 0] },
            name: { $arrayElemAt: ['$c.name', 0] },
            total: 1,
            present: 1,
            absent: 1,
            late: 1,
            excused: 1,
          },
        },
      ]),
    ]);

    const raw = overall[0] || { total: 0, present: 0, absent: 0, late: 0, excused: 0 };
    const attended = raw.present + raw.late + raw.excused;
    const pct = raw.total > 0 ? Math.round((attended / raw.total) * 10000) / 100 : 0;
    ctx.attendance = {
      ...raw,
      attended,
      attendancePercentage: pct,
      formulaNote: 'Percentage counts present + late + excused classes divided by total classes.',
      byCourse: byCourse.map((c) => {
        const cAtt = c.present + c.late + c.excused;
        return {
          ...c,
          attended: cAtt,
          attendancePercentage: c.total > 0 ? Math.round((cAtt / c.total) * 10000) / 100 : 0,
        };
      }),
    };
  }

  if (intents.has('timetable') || intents.has('overview')) {
    const slots = deptId
      ? await TimetableSlot.find({
          department: deptId,
          semester: profile.semester,
          section: profile.section,
          isActive: true,
        })
          .populate('course', 'code name')
          .populate('faculty', 'name')
          .sort('dayOfWeek startMinutes')
      : [];

    ctx.timetable = {
      nextClass: computeNextClass(slots),
      slots: slots.map((s) => ({
        dayOfWeek: s.dayOfWeek,
        startTime: s.startTime,
        endTime: s.endTime,
        room: s.room,
        type: s.type,
        courseCode: s.course?.code,
        courseName: s.course?.name,
        facultyName: s.faculty?.name,
      })),
    };
  }

  if (intents.has('exams') || intents.has('overview')) {
    const now = new Date();
    const examScope = [];
    if (profile?.courses?.length > 0) {
      examScope.push({ course: { $in: profile.courses.map((c) => c._id || c) } });
    }
    if (deptId) {
      examScope.push({
        department: deptId,
        semester: profile.semester,
        section: { $in: ['ALL', profile.section] },
      });
    }

    const [upcomingExams, publishedResults] = await Promise.all([
      examScope.length > 0
        ? Exam.find({ date: { $gte: now }, $or: examScope })
            .populate('course', 'code name')
            .sort('date')
            .limit(8)
        : [],
      ExamResult.find({ student: user._id, isPublished: true })
        .populate('exam', 'title type maxMarks passingMarks date')
        .populate('course', 'code name')
        .sort('-publishedAt -createdAt')
        .limit(12),
    ]);

    let obtained = 0;
    let max = 0;
    for (const r of publishedResults) {
      if (r.exam?.maxMarks) {
        max += r.exam.maxMarks;
        if (!r.isAbsent) obtained += r.marksObtained;
      }
    }

    ctx.exams = {
      upcoming: upcomingExams.map((e) => ({
        title: e.title,
        courseCode: e.course?.code,
        courseName: e.course?.name,
        type: e.type,
        date: e.date,
        startTime: e.startTime,
        room: e.room,
        maxMarks: e.maxMarks,
      })),
      publishedResults: publishedResults.map((r) => ({
        examTitle: r.exam?.title,
        courseCode: r.course?.code,
        marksObtained: r.marksObtained,
        maxMarks: r.exam?.maxMarks,
        grade: r.grade,
        isAbsent: r.isAbsent,
      })),
      averagePercentage: max > 0 ? Math.round((obtained / max) * 10000) / 100 : 0,
    };
  }

  if (intents.has('fees') || intents.has('overview')) {
    const feeRecords = await FeeRecord.find({ student: user._id }).sort('-createdAt').limit(12);
    let totalBilled = 0;
    let totalPaid = 0;
    let totalPending = 0;
    for (const f of feeRecords) {
      totalBilled += f.totalAmount;
      totalPaid += f.paidAmount;
      totalPending += f.remainingBalance;
    }
    ctx.fees = {
      summary: {
        totalRecords: feeRecords.length,
        totalBilled: FeeRecord.round2(totalBilled),
        totalPaid: FeeRecord.round2(totalPaid),
        totalPending: FeeRecord.round2(totalPending),
      },
      records: feeRecords.map((f) => ({
        title: f.title,
        category: f.category,
        semester: f.semester,
        totalAmount: f.totalAmount,
        paidAmount: f.paidAmount,
        remainingBalance: f.remainingBalance,
        status: f.status,
        dueDate: f.dueDate,
        transactions: (f.transactions || []).map((t) => ({
          amount: t.amount,
          method: t.method,
          referenceId: t.referenceId,
          paidAt: t.paidAt,
        })),
      })),
    };
  }

  if (intents.has('complaints') || intents.has('overview')) {
    const complaints = await Complaint.find({ submittedBy: user._id }).sort('-createdAt').limit(10);
    ctx.complaints = complaints.map((c) => ({
      ticketNo: c.ticketNo,
      subject: c.subject,
      category: c.category,
      priority: c.priority,
      status: c.status,
      resolutionNote: c.resolutionNote,
      createdAt: c.createdAt,
    }));
  }

  if (intents.has('faculty') || intents.has('courses')) {
    const courseFilter = [];
    if (profile?.courses?.length > 0) {
      courseFilter.push({ _id: { $in: profile.courses.map((c) => c._id || c) } });
    }
    if (deptId) {
      courseFilter.push({ department: deptId, semester: profile.semester });
    }
    const courses =
      courseFilter.length > 0
        ? await Course.find({ isActive: true, $or: courseFilter })
            .populate('faculty', 'name email')
            .populate('department', 'code name')
        : [];

    const facultyIds = courses.map((c) => c.faculty?._id).filter(Boolean);
    const profiles = await FacultyProfile.find({ user: { $in: facultyIds } })
      .populate('user', 'name email')
      .populate('department', 'code name');

    ctx.facultyMembers = profiles.map((fp) => ({
      name: fp.user?.name,
      email: fp.user?.email,
      designation: fp.designation,
      officeRoom: fp.officeRoom,
      department: fp.department?.name,
      courses: courses
        .filter((c) => String(c.faculty?._id) === String(fp.user?._id))
        .map((c) => `${c.code} (${c.name})`),
    }));
  }

  if (intents.has('notices') || intents.has('events') || intents.has('overview')) {
    const ne = await getVisibleNoticesAndEvents('student', deptId);
    ctx.notices = ne.notices;
    ctx.events = ne.events;
  }

  return ctx;
};

const getFacultyContext = async (user, intents) => {
  const profile = await FacultyProfile.findOne({ user: user._id }).populate('department', 'name code');
  const assignedCourses = await Course.find({ faculty: user._id, isActive: true })
    .populate('department', 'name code')
    .sort('semester code');

  const courseIds = assignedCourses.map((c) => c._id);
  const deptSemPairs = assignedCourses.map((c) => ({
    department: c.department?._id || c.department,
    semester: c.semester,
  }));

  const ctx = {
    role: 'faculty',
    faculty: {
      name: user.name,
      designation: profile?.designation || 'Faculty',
      department: profile?.department?.name || 'Academic',
    },
    assignedCourses: assignedCourses.map((c) => ({
      code: c.code,
      name: c.name,
      semester: c.semester,
      credits: c.credits,
      department: c.department?.code,
    })),
  };

  if (intents.has('students') || intents.has('overview') || intents.has('courses')) {
    ctx.enrolledStudentCount =
      courseIds.length > 0
        ? await StudentProfile.countDocuments({
            $or: [{ courses: { $in: courseIds } }, ...deptSemPairs],
          })
        : 0;
  }

  if (intents.has('attendance') || intents.has('overview')) {
    const breakdown =
      courseIds.length > 0
        ? await Attendance.aggregate([
            { $match: { course: { $in: courseIds } } },
            {
              $group: {
                _id: '$course',
                total: { $sum: 1 },
                present: { $sum: { $cond: [{ $eq: ['$status', 'present'] }, 1, 0] } },
                late: { $sum: { $cond: [{ $eq: ['$status', 'late'] }, 1, 0] } },
                excused: { $sum: { $cond: [{ $eq: ['$status', 'excused'] }, 1, 0] } },
                absent: { $sum: { $cond: [{ $eq: ['$status', 'absent'] }, 1, 0] } },
              },
            },
            { $lookup: { from: 'courses', localField: '_id', foreignField: '_id', as: 'c' } },
            {
              $project: {
                _id: 0,
                code: { $arrayElemAt: ['$c.code', 0] },
                name: { $arrayElemAt: ['$c.name', 0] },
                total: 1,
                present: 1,
                late: 1,
                excused: 1,
                absent: 1,
              },
            },
          ])
        : [];

    const lowAttendance =
      courseIds.length > 0
        ? await Attendance.aggregate([
            { $match: { course: { $in: courseIds } } },
            {
              $group: {
                _id: { student: '$student', course: '$course' },
                total: { $sum: 1 },
                attended: {
                  $sum: {
                    $cond: [{ $in: ['$status', ['present', 'late', 'excused']] }, 1, 0],
                  },
                },
              },
            },
            {
              $project: {
                total: 1,
                attended: 1,
                pct: {
                  $cond: [
                    { $gt: ['$total', 0] },
                    { $round: [{ $multiply: [{ $divide: ['$attended', '$total'] }, 100] }, 2] },
                    0,
                  ],
                },
              },
            },
            { $match: { pct: { $lt: 75 } } },
            { $lookup: { from: 'users', localField: '_id.student', foreignField: '_id', as: 'u' } },
            { $lookup: { from: 'courses', localField: '_id.course', foreignField: '_id', as: 'c' } },
            {
              $project: {
                _id: 0,
                studentName: { $arrayElemAt: ['$u.name', 0] },
                courseCode: { $arrayElemAt: ['$c.code', 0] },
                attended: 1,
                total: 1,
                attendancePercentage: '$pct',
              },
            },
            { $limit: 15 },
          ])
        : [];

    ctx.attendance = {
      byCourse: breakdown.map((b) => {
        const att = b.present + b.late + b.excused;
        return {
          ...b,
          attended: att,
          attendancePercentage: b.total > 0 ? Math.round((att / b.total) * 10000) / 100 : 0,
        };
      }),
      lowAttendanceStudents: lowAttendance,
    };
  }

  if (intents.has('timetable') || intents.has('overview')) {
    const slots = await TimetableSlot.find({ faculty: user._id, isActive: true })
      .populate('course', 'code name')
      .sort('dayOfWeek startMinutes');
    ctx.timetable = {
      nextClass: computeNextClass(slots),
      slots: slots.map((s) => ({
        dayOfWeek: s.dayOfWeek,
        startTime: s.startTime,
        endTime: s.endTime,
        room: s.room,
        type: s.type,
        section: s.section,
        courseCode: s.course?.code,
        courseName: s.course?.name,
      })),
    };
  }

  if (intents.has('exams') || intents.has('overview')) {
    const now = new Date();
    const [upcomingExams, recentResults] =
      courseIds.length > 0
        ? await Promise.all([
            Exam.find({ course: { $in: courseIds }, date: { $gte: now } })
              .populate('course', 'code name')
              .sort('date')
              .limit(8),
            ExamResult.find({ course: { $in: courseIds } })
              .populate('exam', 'title maxMarks')
              .populate('course', 'code')
              .populate('student', 'name')
              .sort('-createdAt')
              .limit(12),
          ])
        : [[], []];

    ctx.exams = {
      upcoming: upcomingExams.map((e) => ({
        title: e.title,
        courseCode: e.course?.code,
        type: e.type,
        date: e.date,
        startTime: e.startTime,
        room: e.room,
        maxMarks: e.maxMarks,
      })),
      authorizedResults: recentResults.map((r) => ({
        examTitle: r.exam?.title,
        courseCode: r.course?.code,
        studentName: r.student?.name,
        marksObtained: r.marksObtained,
        maxMarks: r.exam?.maxMarks,
        grade: r.grade,
        isPublished: r.isPublished,
      })),
    };
  }

  if (intents.has('notices') || intents.has('events') || intents.has('overview')) {
    const ne = await getVisibleNoticesAndEvents(
      'faculty',
      profile?.department?._id || profile?.department
    );
    ctx.notices = ne.notices;
    ctx.events = ne.events;
  }

  return ctx;
};

const getAdminContext = async (intents) => {
  const now = new Date();
  const [students, faculty, courses, departments, users] = await Promise.all([
    StudentProfile.countDocuments(),
    FacultyProfile.countDocuments(),
    Course.countDocuments({ isActive: true }),
    Department.countDocuments({ isActive: true }),
    User.countDocuments(),
  ]);

  const ctx = {
    role: 'admin',
    totals: { students, faculty, courses, departments, users },
  };

  if (intents.has('attendance') || intents.has('overview') || intents.has('issues')) {
    const [att] = await Attendance.aggregate([
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          present: { $sum: { $cond: [{ $eq: ['$status', 'present'] }, 1, 0] } },
          late: { $sum: { $cond: [{ $eq: ['$status', 'late'] }, 1, 0] } },
          excused: { $sum: { $cond: [{ $eq: ['$status', 'excused'] }, 1, 0] } },
          absent: { $sum: { $cond: [{ $eq: ['$status', 'absent'] }, 1, 0] } },
        },
      },
    ]);
    const raw = att || { total: 0, present: 0, late: 0, excused: 0, absent: 0 };
    const attended = raw.present + raw.late + raw.excused;
    ctx.attendance = {
      ...raw,
      attended,
      attendancePercentage: raw.total > 0 ? Math.round((attended / raw.total) * 10000) / 100 : 0,
    };
  }

  if (intents.has('fees') || intents.has('overview') || intents.has('issues')) {
    const [fee] = await FeeRecord.aggregate([
      {
        $group: {
          _id: null,
          totalRecords: { $sum: 1 },
          totalBilled: { $sum: '$totalAmount' },
          totalCollected: { $sum: '$paidAmount' },
          totalPending: { $sum: '$remainingBalance' },
          overdueCount: { $sum: { $cond: [{ $eq: ['$status', 'overdue'] }, 1, 0] } },
          pendingCount: { $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] } },
          partialCount: { $sum: { $cond: [{ $eq: ['$status', 'partial'] }, 1, 0] } },
        },
      },
    ]);
    ctx.fees = fee || {
      totalRecords: 0,
      totalBilled: 0,
      totalCollected: 0,
      totalPending: 0,
      overdueCount: 0,
      pendingCount: 0,
      partialCount: 0,
    };
  }

  if (intents.has('complaints') || intents.has('overview') || intents.has('issues')) {
    const [rows, openList] = await Promise.all([
      Complaint.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
      Complaint.find({ status: { $in: ['Pending', 'In Progress'] } })
        .select('ticketNo category priority subject status createdAt')
        .sort('-createdAt')
        .limit(8),
    ]);
    const byStatus = { Pending: 0, 'In Progress': 0, Resolved: 0, Rejected: 0 };
    for (const r of rows) if (r._id in byStatus) byStatus[r._id] = r.count;
    ctx.complaints = {
      byStatus,
      unresolvedCount: byStatus.Pending + byStatus['In Progress'],
      recentUnresolved: openList,
    };
  }

  if (intents.has('exams') || intents.has('overview')) {
    const exams = await Exam.find({ date: { $gte: now }, status: { $ne: 'published' } })
      .populate('course', 'code name')
      .sort('date')
      .limit(8);
    ctx.upcomingExams = exams.map((e) => ({
      title: e.title,
      courseCode: e.course?.code,
      type: e.type,
      date: e.date,
      startTime: e.startTime,
      room: e.room,
    }));
  }

  if (intents.has('notices') || intents.has('events') || intents.has('overview')) {
    const ne = await getVisibleNoticesAndEvents('admin', null);
    ctx.notices = ne.notices;
    ctx.events = ne.events;
  }

  if (intents.has('issues') || intents.has('overview')) {
    const [unassignedCourses, inactiveUsers] = await Promise.all([
      Course.countDocuments({ isActive: true, faculty: null }),
      User.countDocuments({ isActive: false }),
    ]);
    ctx.operationalFlags = {
      unassignedCourses,
      inactiveUsers,
    };
  }

  return ctx;
};

const getAuthorizedCampusContext = async (user, intents) => {
  let ctx;
  if (user.role === 'student') ctx = await getStudentContext(user, intents);
  else if (user.role === 'faculty') ctx = await getFacultyContext(user, intents);
  else ctx = await getAdminContext(intents);

  if (intents.has('intelligence') || intents.has('notifications') || intents.has('attendance')) {
    if (user.role === 'student') {
      ctx.intelligence = await getStudentIntelligence(user._id);
    } else if (user.role === 'faculty') {
      ctx.intelligence = await getFacultyIntelligence(user._id);
    } else {
      ctx.intelligence = await getAdminIntelligence({ page: 1, limit: 5 });
    }
  }
  return ctx;
};

module.exports = { getAuthorizedCampusContext };
