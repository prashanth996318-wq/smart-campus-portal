const mongoose = require('mongoose');
const Attendance = require('../models/Attendance');
const Course = require('../models/Course');
const Department = require('../models/Department');
const Exam = require('../models/Exam');
const ExamResult = require('../models/ExamResult');
const StudentProfile = require('../models/StudentProfile');
const TimetableSlot = require('../models/TimetableSlot');
const Notification = require('../models/Notification');
const AcademicConfig = require('../models/AcademicConfig');
const AcademicNote = require('../models/AcademicNote');

const getAcademicConfig = async () => {
  let cfg = await AcademicConfig.findOne({ key: 'default' });
  if (!cfg) {
    cfg = await AcademicConfig.create({ key: 'default' });
  }
  return cfg;
};

const computeCreditedAttended = (counts, config) => {
  let credited = counts.present || 0;
  if (config?.countLateAsAttended !== false) credited += counts.late || 0;
  if (config?.countExcusedAsAttended !== false) credited += counts.excused || 0;
  return credited;
};

/**
 * Pure Attendance Recovery Calculator
 * Formula:
 *   currentPercent = (attended / total) * 100
 *   required = max(0, ceil((t * total - attended) / (1 - t)))  where t = targetPercent / 100
 */
const calculateAttendanceRecovery = ({
  attended,
  total,
  targetPercent = 75,
  remainingScheduledClasses = null,
}) => {
  const safeTotal = Number.isFinite(Number(total)) ? Math.max(0, Math.floor(Number(total))) : 0;
  const rawAttended = Number.isFinite(Number(attended)) ? Math.max(0, Math.floor(Number(attended))) : 0;
  const safeAttended = Math.min(rawAttended, safeTotal);
  const safeTarget = Number.isFinite(Number(targetPercent))
    ? Math.min(100, Math.max(1, Number(targetPercent)))
    : 75;
  const hasRemaining =
    remainingScheduledClasses !== null &&
    remainingScheduledClasses !== undefined &&
    Number.isFinite(Number(remainingScheduledClasses));
  const safeRemaining = hasRemaining ? Math.max(0, Math.floor(Number(remainingScheduledClasses))) : null;

  if (safeTotal === 0) {
    return {
      attended: 0,
      total: 0,
      targetPercent: safeTarget,
      currentPercentage: 0,
      meetsTarget: false,
      achievable: safeRemaining === null ? true : safeRemaining > 0,
      classesNeeded: 0,
      canBufferAbsences: 0,
      remainingScheduledClasses: safeRemaining,
      maxPossiblePercentage: safeRemaining && safeRemaining > 0 ? 100 : 0,
      status: 'insufficient_data',
      explanation: 'No conducted classes recorded yet. Recovery targets will compute once classes begin.',
    };
  }

  const currentPercentage = Math.round((safeAttended / safeTotal) * 10000) / 100;
  const t = safeTarget / 100;

  if (safeTarget >= 100) {
    const meetsTarget = safeAttended === safeTotal;
    const maxPossiblePercentage =
      safeRemaining !== null
        ? Math.round(((safeAttended + safeRemaining) / (safeTotal + safeRemaining)) * 10000) / 100
        : currentPercentage;
    return {
      attended: safeAttended,
      total: safeTotal,
      targetPercent: 100,
      currentPercentage,
      meetsTarget,
      achievable: meetsTarget,
      classesNeeded: meetsTarget ? 0 : null,
      canBufferAbsences: 0,
      remainingScheduledClasses: safeRemaining,
      maxPossiblePercentage,
      status: meetsTarget ? 'on_track' : 'unachievable_100',
      explanation: meetsTarget
        ? 'You currently have 100% attendance.'
        : 'A 100% target cannot be mathematically reached once any class has been missed.',
    };
  }

  const meetsTarget = currentPercentage >= safeTarget;
  const classesNeeded = meetsTarget
    ? 0
    : Math.max(0, Math.ceil((t * safeTotal - safeAttended) / (1 - t)));

  // How many consecutive absences can be absorbed while staying >= targetPercent
  const canBufferAbsences = meetsTarget
    ? Math.max(0, Math.floor(safeAttended / t - safeTotal))
    : 0;

  const maxPossiblePercentage =
    safeRemaining !== null
      ? Math.round(((safeAttended + safeRemaining) / (safeTotal + safeRemaining)) * 10000) / 100
      : null;

  const achievable = safeRemaining === null ? true : classesNeeded <= safeRemaining;

  let explanation;
  if (meetsTarget) {
    explanation = `You are meeting the ${safeTarget}% target (${currentPercentage}%). You can miss up to ${canBufferAbsences} consecutive class(es) and stay at or above ${safeTarget}%.`;
  } else if (achievable) {
    explanation = `Attend ${classesNeeded} consecutive class(es) without absences to raise your attendance from ${currentPercentage}% to at least ${safeTarget}%.`;
  } else {
    explanation = `Reaching ${safeTarget}% requires ${classesNeeded} consecutive classes, which exceeds the ${safeRemaining} remaining scheduled class(es) (max possible: ${maxPossiblePercentage}%).`;
  }

  return {
    attended: safeAttended,
    total: safeTotal,
    targetPercent: safeTarget,
    currentPercentage,
    meetsTarget,
    achievable,
    classesNeeded,
    canBufferAbsences,
    remainingScheduledClasses: safeRemaining,
    maxPossiblePercentage,
    status: meetsTarget ? 'on_track' : achievable ? 'recoverable' : 'at_risk_remaining',
    explanation,
  };
};

/**
 * Explainable Rule-Based Academic Support Classifier
 * Uses ONLY attendance and published examination performance (never financial/fee/complaint/personal fields).
 */
const evaluateSupportPriority = ({
  totalClasses,
  attendancePercentage,
  publishedExamCount,
  examAveragePercentage,
  config,
}) => {
  const minAtt = config?.minimumAttendancePercent ?? 75;
  const modAtt = config?.moderateRiskAttendancePercent ?? 80;
  const highAtt = config?.highRiskAttendancePercent ?? 65;
  const modExam = config?.moderateRiskExamPercent ?? 60;
  const highExam = config?.highRiskExamPercent ?? 45;

  if ((totalClasses || 0) < 3 && (publishedExamCount || 0) === 0) {
    return {
      supportPriority: 'insufficient_data',
      belowMinimumAttendance: false,
      reasons: ['Fewer than 3 attendance records and no published exam results are available yet.'],
      recommendations: ['Continue attending scheduled lectures so baseline academic indicators can be computed.'],
      advisoryNotice:
        'Academic support indicators are rule-based and advisory only; they never automatically restrict exams or grades.',
    };
  }

  const reasons = [];
  const recommendations = [];
  let level = 'low';
  const belowMinimumAttendance = totalClasses >= 3 && attendancePercentage < minAtt;

  if (totalClasses >= 3) {
    if (attendancePercentage < highAtt) {
      level = 'high';
      reasons.push(`Overall attendance (${attendancePercentage}%) is below the high-support threshold (${highAtt}%).`);
      recommendations.push(`Prioritize attending upcoming classes to recover toward the ${minAtt}% institutional target.`);
    } else if (attendancePercentage < modAtt) {
      level = 'moderate';
      reasons.push(
        `Overall attendance (${attendancePercentage}%) is in the ${highAtt}%–${modAtt}% moderate-support band.`
      );
      recommendations.push(`Maintain consistent attendance to reach or stay above ${modAtt}%.`);
    }

    if (belowMinimumAttendance) {
      reasons.push(`Minimum-attendance warning: ${attendancePercentage}% is below the ${minAtt}% requirement.`);
      recommendations.push(`Follow the recovery calculator to reach the ${minAtt}% institutional minimum.`);
    }
  }

  if (publishedExamCount > 0) {
    if (examAveragePercentage < highExam) {
      level = 'high';
      reasons.push(`Published exam average (${examAveragePercentage}%) is below ${highExam}%.`);
      recommendations.push('Schedule faculty office hours or peer mentoring for recent exam topics.');
    } else if (examAveragePercentage < modExam) {
      if (level !== 'high') level = 'moderate';
      reasons.push(`Published exam average (${examAveragePercentage}%) is below ${modExam}%.`);
      recommendations.push('Review assessment feedback and focus on weaker modules.');
    }
  }

  if (reasons.length === 0) {
    reasons.push(`Attendance (${attendancePercentage}%) and academic metrics meet institutional expectations.`);
    recommendations.push('Keep up your current study and attendance consistency.');
  }

  return {
    supportPriority: level,
    belowMinimumAttendance,
    reasons,
    recommendations,
    advisoryNotice:
      'Academic support indicators are transparent, rule-based, and advisory only; human faculty/admin review governs any intervention.',
  };
};

const getStudentIntelligence = async (studentId, configOverride = null) => {
  const config = configOverride || (await getAcademicConfig());
  const sid = new mongoose.Types.ObjectId(studentId);

  const [courseRows, examResults, alerts, profile] = await Promise.all([
    Attendance.aggregate([
      { $match: { student: sid } },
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
          as: 'courseDoc',
        },
      },
      { $unwind: { path: '$courseDoc', preserveNullAndEmptyArrays: true } },
      { $sort: { 'courseDoc.code': 1 } },
    ]),
    ExamResult.find({ student: sid, isPublished: true })
      .populate({
        path: 'exam',
        select: 'title date maxMarks examType course',
        populate: { path: 'course', select: 'code name' },
      })
      .sort({ createdAt: 1 }),
    Notification.find({
      recipient: sid,
      category: { $in: ['attendance', 'academic_alert'] },
    })
      .sort({ createdAt: -1 })
      .limit(8),
    StudentProfile.findOne({ user: sid }).populate('department', 'code name'),
  ]);

  let overallTotal = 0;
  let overallAttended = 0;

  const courseBreakdown = courseRows.map((row) => {
    const attended = computeCreditedAttended(row, config);
    overallTotal += row.total;
    overallAttended += attended;
    const recovery = calculateAttendanceRecovery({
      attended,
      total: row.total,
      targetPercent: config.minimumAttendancePercent,
    });
    return {
      courseId: row._id,
      courseCode: row.courseDoc?.code || 'COURSE',
      courseName: row.courseDoc?.name || 'Course',
      total: row.total,
      present: row.present,
      absent: row.absent,
      late: row.late,
      excused: row.excused,
      attended,
      attendancePercentage: recovery.currentPercentage,
      recovery,
    };
  });

  const overallRecovery = calculateAttendanceRecovery({
    attended: overallAttended,
    total: overallTotal,
    targetPercent: config.minimumAttendancePercent,
  });

  const publishedExams = examResults
    .filter((r) => r.exam)
    .map((r) => {
      const pct = r.exam.maxMarks > 0 ? Math.round((r.marksObtained / r.exam.maxMarks) * 10000) / 100 : 0;
      return {
        resultId: r._id,
        examTitle: r.exam.title,
        courseCode: r.exam.course?.code || '',
        courseName: r.exam.course?.name || '',
        date: r.exam.date,
        marksObtained: r.marksObtained,
        maxMarks: r.exam.maxMarks,
        percentage: pct,
        grade: r.grade,
      };
    });

  const examAveragePercentage =
    publishedExams.length > 0
      ? Math.round((publishedExams.reduce((acc, x) => acc + x.percentage, 0) / publishedExams.length) * 100) / 100
      : 0;

  const support = evaluateSupportPriority({
    totalClasses: overallTotal,
    attendancePercentage: overallRecovery.currentPercentage,
    publishedExamCount: publishedExams.length,
    examAveragePercentage,
    config,
  });

  return {
    studentProfile: profile
      ? {
          rollNumber: profile.rollNumber,
          semester: profile.semester,
          section: profile.section,
          department: profile.department,
        }
      : null,
    policy: {
      minimumAttendancePercent: config.minimumAttendancePercent,
      countLateAsAttended: config.countLateAsAttended,
      countExcusedAsAttended: config.countExcusedAsAttended,
      institutionTimezone: config.institutionTimezone,
    },
    overview: {
      totalClasses: overallTotal,
      attendedClasses: overallAttended,
      attendancePercentage: overallRecovery.currentPercentage,
      publishedExamCount: publishedExams.length,
      examAveragePercentage,
      ...support,
    },
    overallRecovery,
    courseBreakdown,
    publishedExams,
    recentAlerts: alerts,
  };
};

const getFacultyIntelligence = async (facultyId, { courseId } = {}) => {
  const config = await getAcademicConfig();
  const courseFilter = { faculty: facultyId };
  if (courseId) courseFilter._id = courseId;

  const courses = await Course.find(courseFilter).populate('department', 'code name').sort({ code: 1 });
  const courseIds = courses.map((c) => c._id);

  if (courseIds.length === 0) {
    return {
      policy: {
        minimumAttendancePercent: config.minimumAttendancePercent,
        moderateRiskAttendancePercent: config.moderateRiskAttendancePercent,
        highRiskAttendancePercent: config.highRiskAttendancePercent,
      },
      courses: [],
      studentsNeedingSupport: [],
      courseTrends: [],
      notes: [],
    };
  }

  const [aggRows, examAgg, notes] = await Promise.all([
    Attendance.aggregate([
      { $match: { course: { $in: courseIds } } },
      {
        $group: {
          _id: { course: '$course', student: '$student' },
          total: { $sum: 1 },
          present: { $sum: { $cond: [{ $eq: ['$status', 'present'] }, 1, 0] } },
          absent: { $sum: { $cond: [{ $eq: ['$status', 'absent'] }, 1, 0] } },
          late: { $sum: { $cond: [{ $eq: ['$status', 'late'] }, 1, 0] } },
          excused: { $sum: { $cond: [{ $eq: ['$status', 'excused'] }, 1, 0] } },
        },
      },
      {
        $lookup: {
          from: 'users',
          localField: '_id.student',
          foreignField: '_id',
          as: 'studentUser',
        },
      },
      { $unwind: { path: '$studentUser', preserveNullAndEmptyArrays: true } },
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
      { $match: { 'examDoc.course': { $in: courseIds } } },
      {
        $group: {
          _id: '$student',
          count: { $sum: 1 },
          avgPct: {
            $avg: {
              $cond: [
                { $gt: ['$examDoc.maxMarks', 0] },
                { $multiply: [{ $divide: ['$marksObtained', '$examDoc.maxMarks'] }, 100] },
                0,
              ],
            },
          },
        },
      },
    ]),
    AcademicNote.find({ course: { $in: courseIds } })
      .populate('student', 'name email')
      .populate('course', 'code name')
      .populate('author', 'name role')
      .sort({ createdAt: -1 })
      .limit(20),
  ]);

  const examMap = new Map(examAgg.map((e) => [String(e._id), e]));
  const courseMap = new Map(courses.map((c) => [String(c._id), c]));

  const courseTotals = new Map();
  const studentsNeedingSupport = [];

  for (const row of aggRows) {
    const cid = String(row._id.course);
    const sid = String(row._id.student);
    const attended = computeCreditedAttended(row, config);
    const pct = row.total > 0 ? Math.round((attended / row.total) * 10000) / 100 : 0;

    if (!courseTotals.has(cid)) {
      const c = courseMap.get(cid);
      courseTotals.set(cid, {
        courseId: cid,
        code: c?.code || '',
        name: c?.name || '',
        totalRecords: 0,
        attendedRecords: 0,
        studentCount: 0,
        belowMinimumCount: 0,
      });
    }
    const ct = courseTotals.get(cid);
    ct.totalRecords += row.total;
    ct.attendedRecords += attended;
    ct.studentCount += 1;
    if (pct < config.minimumAttendancePercent) ct.belowMinimumCount += 1;

    const ex = examMap.get(sid);
    const support = evaluateSupportPriority({
      totalClasses: row.total,
      attendancePercentage: pct,
      publishedExamCount: ex?.count || 0,
      examAveragePercentage: ex ? Math.round(ex.avgPct * 100) / 100 : 0,
      config,
    });

    if (support.supportPriority === 'high' || support.supportPriority === 'moderate') {
      const c = courseMap.get(cid);
      studentsNeedingSupport.push({
        studentId: sid,
        studentName: row.studentUser?.name || 'Student',
        studentEmail: row.studentUser?.email || '',
        courseId: cid,
        courseCode: c?.code || '',
        courseName: c?.name || '',
        attended,
        total: row.total,
        attendancePercentage: pct,
        examAveragePercentage: ex ? Math.round(ex.avgPct * 100) / 100 : null,
        supportPriority: support.supportPriority,
        reasons: support.reasons,
      });
    }
  }

  const courseTrends = Array.from(courseTotals.values()).map((c) => ({
    ...c,
    attendancePercentage:
      c.totalRecords > 0 ? Math.round((c.attendedRecords / c.totalRecords) * 10000) / 100 : 0,
  }));

  return {
    policy: {
      minimumAttendancePercent: config.minimumAttendancePercent,
      moderateRiskAttendancePercent: config.moderateRiskAttendancePercent,
      highRiskAttendancePercent: config.highRiskAttendancePercent,
    },
    courses: courses.map((c) => ({ _id: c._id, code: c.code, name: c.name })),
    courseTrends,
    studentsNeedingSupport: studentsNeedingSupport.sort((a, b) => a.attendancePercentage - b.attendancePercentage),
    notes,
  };
};

const getAdminIntelligence = async ({ search = '', page = 1, limit = 10 } = {}) => {
  const config = await getAcademicConfig();

  const [deptRows, studentAgg, examAgg, notes] = await Promise.all([
    Attendance.aggregate([
      {
        $lookup: {
          from: 'courses',
          localField: 'course',
          foreignField: '_id',
          as: 'courseDoc',
        },
      },
      { $unwind: '$courseDoc' },
      {
        $group: {
          _id: '$courseDoc.department',
          total: { $sum: 1 },
          present: { $sum: { $cond: [{ $eq: ['$status', 'present'] }, 1, 0] } },
          late: { $sum: { $cond: [{ $eq: ['$status', 'late'] }, 1, 0] } },
          excused: { $sum: { $cond: [{ $eq: ['$status', 'excused'] }, 1, 0] } },
          absent: { $sum: { $cond: [{ $eq: ['$status', 'absent'] }, 1, 0] } },
        },
      },
      {
        $lookup: {
          from: 'departments',
          localField: '_id',
          foreignField: '_id',
          as: 'deptDoc',
        },
      },
      { $unwind: { path: '$deptDoc', preserveNullAndEmptyArrays: true } },
    ]),
    Attendance.aggregate([
      {
        $group: {
          _id: '$student',
          total: { $sum: 1 },
          present: { $sum: { $cond: [{ $eq: ['$status', 'present'] }, 1, 0] } },
          late: { $sum: { $cond: [{ $eq: ['$status', 'late'] }, 1, 0] } },
          excused: { $sum: { $cond: [{ $eq: ['$status', 'excused'] }, 1, 0] } },
          absent: { $sum: { $cond: [{ $eq: ['$status', 'absent'] }, 1, 0] } },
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
      { $unwind: { path: '$userDoc', preserveNullAndEmptyArrays: true } },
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
        $group: {
          _id: '$student',
          count: { $sum: 1 },
          avgPct: {
            $avg: {
              $cond: [
                { $gt: ['$examDoc.maxMarks', 0] },
                { $multiply: [{ $divide: ['$marksObtained', '$examDoc.maxMarks'] }, 100] },
                0,
              ],
            },
          },
        },
      },
    ]),
    AcademicNote.find()
      .populate('student', 'name email')
      .populate('course', 'code name')
      .populate('author', 'name role')
      .sort({ createdAt: -1 })
      .limit(20),
  ]);

  const examMap = new Map(examAgg.map((e) => [String(e._id), e]));
  const distribution = { low: 0, moderate: 0, high: 0, insufficient_data: 0 };
  const studentMonitors = [];

  for (const row of studentAgg) {
    const sid = String(row._id);
    const attended = computeCreditedAttended(row, config);
    const attPct = row.total > 0 ? Math.round((attended / row.total) * 10000) / 100 : 0;
    const ex = examMap.get(sid);
    const examAvg = ex ? Math.round(ex.avgPct * 100) / 100 : 0;

    const support = evaluateSupportPriority({
      totalClasses: row.total,
      attendancePercentage: attPct,
      publishedExamCount: ex?.count || 0,
      examAveragePercentage: examAvg,
      config,
    });

    distribution[support.supportPriority] += 1;

    const name = row.userDoc?.name || 'Student';
    const email = row.userDoc?.email || '';
    const q = search.trim().toLowerCase();
    if (!q || name.toLowerCase().includes(q) || email.toLowerCase().includes(q)) {
      studentMonitors.push({
        studentId: sid,
        name,
        email,
        totalClasses: row.total,
        attendedClasses: attended,
        attendancePercentage: attPct,
        publishedExamCount: ex?.count || 0,
        examAveragePercentage: ex ? examAvg : null,
        supportPriority: support.supportPriority,
        reasons: support.reasons,
      });
    }
  }

  studentMonitors.sort((a, b) => {
    const rank = { high: 0, moderate: 1, insufficient_data: 2, low: 3 };
    return rank[a.supportPriority] - rank[b.supportPriority] || a.attendancePercentage - b.attendancePercentage;
  });

  const totalMonitored = studentMonitors.length;
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(50, Math.max(1, Number(limit) || 10));
  const pagedStudents = studentMonitors.slice((safePage - 1) * safeLimit, safePage * safeLimit);

  const departmentSummaries = deptRows.map((d) => {
    const attended = computeCreditedAttended(d, config);
    return {
      departmentId: d._id,
      code: d.deptDoc?.code || 'DEPT',
      name: d.deptDoc?.name || 'Department',
      totalRecords: d.total,
      attendedRecords: attended,
      attendancePercentage: d.total > 0 ? Math.round((attended / d.total) * 10000) / 100 : 0,
    };
  });

  return {
    config,
    distribution,
    departmentSummaries,
    monitoredStudents: pagedStudents,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total: totalMonitored,
      totalPages: Math.max(1, Math.ceil(totalMonitored / safeLimit)),
    },
    notes,
  };
};

module.exports = {
  getAcademicConfig,
  computeCreditedAttended,
  calculateAttendanceRecovery,
  evaluateSupportPriority,
  getStudentIntelligence,
  getFacultyIntelligence,
  getAdminIntelligence,
};
