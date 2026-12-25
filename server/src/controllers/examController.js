const Exam = require('../models/Exam');
const ExamResult = require('../models/ExamResult');
const Course = require('../models/Course');
const Department = require('../models/Department');
const User = require('../models/User');
const StudentProfile = require('../models/StudentProfile');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { parsePagination, sendPaginatedResponse } = require('../utils/pagination');
const {
  dispatchToRecipients,
  findEligibleStudentsForCourse,
  createAndEmitNotification,
  formatDateInTimezone,
} = require('../services/notificationService');

const EXAM_POPULATE = [
  { path: 'course', select: 'code name semester credits faculty' },
  { path: 'department', select: 'name code building' },
  { path: 'createdBy', select: 'name email role' },
];

const RESULT_POPULATE = [
  {
    path: 'exam',
    select: 'title type date startTime durationMinutes maxMarks passingMarks status publishedAt semester',
  },
  { path: 'course', select: 'code name semester credits' },
  { path: 'student', select: 'name email avatarUrl' },
  { path: 'gradedBy', select: 'name email role' },
];

const ensureCanGradeCourse = async (user, courseId) => {
  const course = await Course.findById(courseId);
  if (!course) throw ApiError.notFound('Course not found.');
  if (user.role === 'faculty' && String(course.faculty) !== String(user._id)) {
    throw ApiError.forbidden('You can only manage results for your assigned courses.');
  }
  return course;
};

/**
 * GET /api/v1/exams
 */
const listExams = asyncHandler(async (req, res) => {
  const { page, limit, skip, sort, searchRegex } = parsePagination(req.query, {
    allowedSortFields: ['date', 'title', 'type', 'status', 'semester', 'createdAt'],
    defaultSort: 'date',
  });

  const filter = {};
  if (req.query.type) filter.type = req.query.type;
  if (req.query.status) filter.status = req.query.status;
  if (req.query.department) filter.department = req.query.department;
  if (req.query.course) filter.course = req.query.course;
  if (req.query.semester) filter.semester = req.query.semester;
  if (searchRegex) {
    filter.$or = [{ title: searchRegex }, { room: searchRegex }, { instructions: searchRegex }];
  }

  if (req.user.role === 'faculty') {
    const assignedIds = await Course.find({ faculty: req.user._id }).distinct('_id');
    if (req.query.course) {
      const allowed = assignedIds.some((id) => String(id) === String(req.query.course));
      if (!allowed) {
        throw ApiError.forbidden('You can only view exams for your assigned courses.');
      }
    } else {
      if (assignedIds.length === 0) {
        return sendPaginatedResponse(res, { data: [], page, limit, total: 0 });
      }
      filter.course = { $in: assignedIds };
    }
  } else if (req.user.role === 'student') {
    const profile = await StudentProfile.findOne({ user: req.user._id });
    if (!profile) {
      return sendPaginatedResponse(res, { data: [], page, limit, total: 0 });
    }
    const scopeOr = [];
    if (profile.courses && profile.courses.length > 0) {
      scopeOr.push({ course: { $in: profile.courses } });
    }
    if (profile.department) {
      scopeOr.push({
        department: profile.department,
        semester: profile.semester,
        section: { $in: ['ALL', profile.section] },
      });
    }
    if (scopeOr.length === 0) {
      return sendPaginatedResponse(res, { data: [], page, limit, total: 0 });
    }
    filter.$and = [...(filter.$and || []), { $or: scopeOr }];
  }

  const [exams, total] = await Promise.all([
    Exam.find(filter).populate(EXAM_POPULATE).sort(sort).skip(skip).limit(limit),
    Exam.countDocuments(filter),
  ]);

  return sendPaginatedResponse(res, {
    data: exams,
    page,
    limit,
    total,
  });
});

/**
 * GET /api/v1/exams/:id
 */
const getExamById = asyncHandler(async (req, res) => {
  const exam = await Exam.findById(req.params.id).populate(EXAM_POPULATE);
  if (!exam) {
    throw ApiError.notFound('Examination not found.');
  }

  if (req.user.role === 'faculty') {
    const courseFaculty = exam.course?.faculty;
    if (String(courseFaculty) !== String(req.user._id)) {
      throw ApiError.forbidden('You can only view exams for your assigned courses.');
    }
  } else if (req.user.role === 'student') {
    const profile = await StudentProfile.findOne({ user: req.user._id });
    const inCourses = profile?.courses?.some((id) => String(id) === String(exam.course._id));
    const matchesClass =
      profile?.department &&
      String(profile.department) === String(exam.department._id) &&
      profile.semester === exam.semester &&
      ['ALL', profile.section].includes(exam.section);

    if (!inCourses && !matchesClass) {
      throw ApiError.forbidden('You do not have access to this examination.');
    }
  }

  const resultCount =
    req.user.role === 'student'
      ? undefined
      : await ExamResult.countDocuments({ exam: exam._id });

  return res.status(200).json({
    success: true,
    data: {
      ...exam.toJSON(),
      ...(resultCount !== undefined ? { resultCount } : {}),
    },
  });
});

/**
 * POST /api/v1/exams  (Admin only)
 */
const createExam = asyncHandler(async (req, res) => {
  const {
    title,
    course: courseId,
    department: deptOverride,
    semester: semOverride,
    section,
    type,
    date,
    startTime,
    durationMinutes,
    maxMarks,
    passingMarks,
    room,
    instructions,
    status,
  } = req.body;

  const course = await Course.findById(courseId);
  if (!course) {
    throw ApiError.badRequest('Course not found.');
  }

  const department = deptOverride || course.department;
  const deptExists = await Department.exists({ _id: department });
  if (!deptExists) throw ApiError.badRequest('Department not found.');

  const resolvedPassing =
    passingMarks !== undefined ? passingMarks : Math.round(maxMarks * 0.4 * 100) / 100;
  if (resolvedPassing > maxMarks) {
    throw ApiError.badRequest('Passing marks cannot exceed maximum marks.');
  }

  const exam = await Exam.create({
    title,
    course: courseId,
    department,
    semester: semOverride || course.semester,
    section: section ? section.toUpperCase() : 'ALL',
    type,
    date: new Date(date),
    startTime,
    durationMinutes,
    maxMarks,
    passingMarks: resolvedPassing,
    room: room ? room.toUpperCase() : '',
    instructions: instructions || '',
    status: status || 'scheduled',
    createdBy: req.user._id,
  });

  const populated = await exam.populate(EXAM_POPULATE);

  try {
    const stuIds = await findEligibleStudentsForCourse({
      courseDoc: course,
      departmentId: department,
      semester: exam.semester,
      section: exam.section,
    });
    const recipients = [...stuIds, ...(course.faculty ? [course.faculty] : [])];
    await dispatchToRecipients({
      recipients,
      category: 'exam',
      severity: 'info',
      priority: 'high',
      eventKeyPrefix: `exam:sched:${exam._id}`,
      relatedEntity: { model: 'Exam', id: exam._id },
      title: `Examination Scheduled: ${course.code}`,
      message: `${exam.title} (${course.code} ${course.name}) is scheduled for ${formatDateInTimezone(
        exam.date
      )} at ${exam.startTime}${exam.room ? ` in Room ${exam.room}` : ''}.`,
      link: '/portal/exams',
    });
  } catch {
    // Non-fatal
  }

  return res.status(201).json({
    success: true,
    message: 'Examination created successfully.',
    data: populated,
  });
});

/**
 * PATCH /api/v1/exams/:id  (Admin only)
 */
const updateExam = asyncHandler(async (req, res) => {
  const exam = await Exam.findById(req.params.id);
  if (!exam) {
    throw ApiError.notFound('Examination not found.');
  }

  const updates = { ...req.body };
  if (updates.course) {
    const exists = await Course.exists({ _id: updates.course });
    if (!exists) throw ApiError.badRequest('Course not found.');
  }
  if (updates.department) {
    const exists = await Department.exists({ _id: updates.department });
    if (!exists) throw ApiError.badRequest('Department not found.');
  }

  const nextMax = updates.maxMarks !== undefined ? updates.maxMarks : exam.maxMarks;
  const nextPassing =
    updates.passingMarks !== undefined ? updates.passingMarks : exam.passingMarks;
  if (nextPassing > nextMax) {
    throw ApiError.badRequest('Passing marks cannot exceed maximum marks.');
  }

  if (updates.date) updates.date = new Date(updates.date);
  if (updates.section) updates.section = updates.section.toUpperCase();
  if (updates.room !== undefined) updates.room = updates.room.toUpperCase();

  const prevDate = exam.date?.getTime();
  const prevTime = exam.startTime;
  const prevRoom = exam.room;
  const prevStatus = exam.status;

  Object.assign(exam, updates);
  const justPublished = updates.status === 'published' && prevStatus !== 'published';
  if (justPublished && !exam.publishedAt) {
    exam.publishedAt = new Date();
  }
  await exam.save();

  if (justPublished) {
    await ExamResult.updateMany(
      { exam: exam._id, isPublished: false },
      { $set: { isPublished: true, publishedAt: exam.publishedAt } }
    );
  }

  const populated = await exam.populate(EXAM_POPULATE);

  try {
    const courseDoc = populated.course;
    const scheduleChanged =
      (updates.date && exam.date?.getTime() !== prevDate) ||
      (updates.startTime && exam.startTime !== prevTime) ||
      (updates.room !== undefined && exam.room !== prevRoom) ||
      (updates.status === 'cancelled' && prevStatus !== 'cancelled');

    if (scheduleChanged) {
      const stuIds = await findEligibleStudentsForCourse({
        courseDoc,
        departmentId: exam.department,
        semester: exam.semester,
        section: exam.section,
      });
      const isCancelled = exam.status === 'cancelled';
      await dispatchToRecipients({
        recipients: [...stuIds, ...(courseDoc?.faculty ? [courseDoc.faculty] : [])],
        category: 'exam',
        severity: isCancelled ? 'warning' : 'info',
        priority: 'high',
        eventKeyPrefix: `exam:upd:${exam._id}:${exam.updatedAt.getTime()}`,
        relatedEntity: { model: 'Exam', id: exam._id },
        title: isCancelled
          ? `Examination Cancelled: ${courseDoc?.code || ''}`
          : `Examination Rescheduled: ${courseDoc?.code || ''}`,
        message: isCancelled
          ? `${exam.title} (${courseDoc?.code || ''}) has been cancelled.`
          : `${exam.title} (${courseDoc?.code || ''}) updated to ${formatDateInTimezone(
              exam.date
            )} at ${exam.startTime}${exam.room ? ` (Room ${exam.room})` : ''}.`,
        link: '/portal/exams',
      });
    }

    if (justPublished) {
      const resultStudents = await ExamResult.find({ exam: exam._id, isPublished: true }).distinct('student');
      await dispatchToRecipients({
        recipients: resultStudents,
        category: 'exam',
        severity: 'info',
        priority: 'high',
        eventKeyPrefix: `exam:pub:${exam._id}`,
        relatedEntity: { model: 'Exam', id: exam._id },
        title: `Exam Results Published: ${courseDoc?.code || ''}`,
        message: `Your results for ${exam.title} (${courseDoc?.code || ''}) have been published.`,
        link: '/portal/exams',
      });
    }
  } catch {
    // Non-fatal
  }

  return res.status(200).json({
    success: true,
    message: 'Examination updated successfully.',
    data: populated,
  });
});

/**
 * PATCH /api/v1/exams/:id/publish  (Admin only)
 * Marks the exam AND all its submitted results as published.
 */
const publishExamResults = asyncHandler(async (req, res) => {
  const exam = await Exam.findById(req.params.id);
  if (!exam) {
    throw ApiError.notFound('Examination not found.');
  }

  const now = new Date();
  exam.status = 'published';
  exam.publishedAt = exam.publishedAt || now;
  await exam.save();

  const resultUpdate = await ExamResult.updateMany(
    { exam: exam._id },
    { $set: { isPublished: true, publishedAt: now } }
  );

  const populated = await exam.populate(EXAM_POPULATE);

  try {
    const resultStudents = await ExamResult.find({ exam: exam._id, isPublished: true }).distinct('student');
    await dispatchToRecipients({
      recipients: resultStudents,
      category: 'exam',
      severity: 'info',
      priority: 'high',
      eventKeyPrefix: `exam:pub:${exam._id}`,
      relatedEntity: { model: 'Exam', id: exam._id },
      title: `Exam Results Published: ${populated.course?.code || ''}`,
      message: `Results for ${exam.title} (${populated.course?.code || ''}) are now published.`,
      link: '/portal/exams',
    });
  } catch {
    // Non-fatal
  }

  return res.status(200).json({
    success: true,
    message: `Exam published along with ${resultUpdate.modifiedCount} result(s).`,
    data: {
      exam: populated,
      publishedResultsCount: resultUpdate.modifiedCount,
    },
  });
});

/**
 * DELETE /api/v1/exams/:id  (Admin only)
 */
const deleteExam = asyncHandler(async (req, res) => {
  const exam = await Exam.findById(req.params.id);
  if (!exam) {
    throw ApiError.notFound('Examination not found.');
  }

  const publishedCount = await ExamResult.countDocuments({ exam: exam._id, isPublished: true });
  if (publishedCount > 0) {
    throw ApiError.conflict(
      `Cannot delete examination with ${publishedCount} published result(s).`
    );
  }

  await Promise.all([ExamResult.deleteMany({ exam: exam._id }), exam.deleteOne()]);

  return res.status(200).json({
    success: true,
    message: 'Examination deleted successfully.',
  });
});

/**
 * GET /api/v1/exams/results/my  (Student only — published results only)
 */
const getMyResults = asyncHandler(async (req, res) => {
  const results = await ExamResult.find({
    student: req.user._id,
    isPublished: true,
  })
    .populate(RESULT_POPULATE)
    .sort('-publishedAt -createdAt');

  let totalObtained = 0;
  let totalMax = 0;
  let passedCount = 0;
  let failedCount = 0;

  for (const r of results) {
    const maxMarks = r.exam?.maxMarks || 0;
    const passingMarks = r.exam?.passingMarks ?? maxMarks * 0.4;
    if (!r.isAbsent) {
      totalObtained += r.marksObtained;
      totalMax += maxMarks;
      if (r.marksObtained >= passingMarks) passedCount += 1;
      else failedCount += 1;
    } else {
      totalMax += maxMarks;
      failedCount += 1;
    }
  }

  const averagePercentage =
    totalMax > 0 ? Math.round((totalObtained / totalMax) * 10000) / 100 : 0;

  return res.status(200).json({
    success: true,
    data: {
      summary: {
        totalExams: results.length,
        passedCount,
        failedCount,
        averagePercentage,
      },
      results,
    },
  });
});

/**
 * GET /api/v1/exams/:examId/results
 * Admin: all | Faculty: assigned course | Student: own published result only
 */
const getExamResults = asyncHandler(async (req, res) => {
  const exam = await Exam.findById(req.params.examId);
  if (!exam) {
    throw ApiError.notFound('Examination not found.');
  }

  const filter = { exam: exam._id };

  if (req.user.role === 'student') {
    filter.student = req.user._id;
    filter.isPublished = true;
  } else if (req.user.role === 'faculty') {
    await ensureCanGradeCourse(req.user, exam.course);
  }

  const results = await ExamResult.find(filter).populate(RESULT_POPULATE).sort('-marksObtained');

  return res.status(200).json({
    success: true,
    data: results,
  });
});

/**
 * POST /api/v1/exams/:examId/results  (Admin, Faculty for assigned course)
 */
const addExamResult = asyncHandler(async (req, res) => {
  const exam = await Exam.findById(req.params.examId);
  if (!exam) {
    throw ApiError.notFound('Examination not found.');
  }

  await ensureCanGradeCourse(req.user, exam.course);

  if (req.user.role === 'faculty' && exam.status === 'published') {
    throw ApiError.forbidden('Cannot add new results to an already published examination.');
  }

  const { student, marksObtained, isAbsent = false, grade, remarks } = req.body;

  const studentUser = await User.findById(student);
  if (!studentUser || studentUser.role !== 'student') {
    throw ApiError.badRequest('Student user not found.');
  }

  if (marksObtained > exam.maxMarks) {
    throw ApiError.badRequest(
      `Marks obtained (${marksObtained}) cannot exceed exam maximum marks (${exam.maxMarks}).`
    );
  }

  const duplicate = await ExamResult.exists({ exam: exam._id, student });
  if (duplicate) {
    throw ApiError.conflict('Result for this student and examination already exists.');
  }

  const computedGrade = grade || ExamResult.calculateGrade(marksObtained, exam.maxMarks, isAbsent);
  const isPublished = exam.status === 'published';

  const result = await ExamResult.create({
    exam: exam._id,
    student,
    course: exam.course,
    marksObtained: isAbsent ? 0 : marksObtained,
    isAbsent,
    grade: computedGrade,
    remarks: remarks || '',
    gradedBy: req.user._id,
    isPublished,
    publishedAt: isPublished ? exam.publishedAt || new Date() : null,
  });

  const populated = await result.populate(RESULT_POPULATE);

  return res.status(201).json({
    success: true,
    message: 'Exam result recorded successfully.',
    data: populated,
  });
});

/**
 * POST /api/v1/exams/:examId/results/bulk  (Admin, Faculty for assigned course)
 */
const addBulkExamResults = asyncHandler(async (req, res) => {
  const exam = await Exam.findById(req.params.examId);
  if (!exam) {
    throw ApiError.notFound('Examination not found.');
  }

  await ensureCanGradeCourse(req.user, exam.course);

  if (req.user.role === 'faculty' && exam.status === 'published') {
    throw ApiError.forbidden('Cannot modify results of an already published examination.');
  }

  const { results } = req.body;
  const studentIds = results.map((r) => String(r.student));
  if (new Set(studentIds).size !== studentIds.length) {
    throw ApiError.badRequest('Duplicate student entries found in bulk results payload.');
  }

  const validStudents = await User.countDocuments({
    _id: { $in: studentIds },
    role: 'student',
  });
  if (validStudents !== studentIds.length) {
    throw ApiError.badRequest('One or more student IDs are invalid.');
  }

  for (const r of results) {
    if (r.marksObtained > exam.maxMarks) {
      throw ApiError.badRequest(
        `Marks obtained (${r.marksObtained}) exceed exam max marks (${exam.maxMarks}).`
      );
    }
  }

  const existing = await ExamResult.find({
    exam: exam._id,
    student: { $in: studentIds },
  }).select('student');

  if (existing.length > 0) {
    throw ApiError.conflict(
      `Results already exist for ${existing.length} student(s) in this examination.`
    );
  }

  const isPublished = exam.status === 'published';
  const docs = results.map((r) => {
    const isAbsent = Boolean(r.isAbsent);
    const marks = isAbsent ? 0 : r.marksObtained;
    return {
      exam: exam._id,
      student: r.student,
      course: exam.course,
      marksObtained: marks,
      isAbsent,
      grade: r.grade || ExamResult.calculateGrade(marks, exam.maxMarks, isAbsent),
      remarks: r.remarks || '',
      gradedBy: req.user._id,
      isPublished,
      publishedAt: isPublished ? exam.publishedAt || new Date() : null,
    };
  });

  const inserted = await ExamResult.insertMany(docs, { ordered: true });

  return res.status(201).json({
    success: true,
    message: `Recorded ${inserted.length} examination result(s).`,
    data: inserted,
  });
});

/**
 * PATCH /api/v1/exams/results/:resultId  (Admin, Faculty for assigned course)
 */
const updateExamResult = asyncHandler(async (req, res) => {
  const result = await ExamResult.findById(req.params.resultId);
  if (!result) {
    throw ApiError.notFound('Exam result not found.');
  }

  const exam = await Exam.findById(result.exam);
  if (!exam) {
    throw ApiError.notFound('Associated examination not found.');
  }

  await ensureCanGradeCourse(req.user, exam.course);

  if (req.user.role === 'faculty' && (exam.status === 'published' || result.isPublished)) {
    throw ApiError.forbidden('Published results can only be updated by an administrator.');
  }

  const nextAbsent = req.body.isAbsent !== undefined ? req.body.isAbsent : result.isAbsent;
  const nextMarks =
    nextAbsent
      ? 0
      : req.body.marksObtained !== undefined
      ? req.body.marksObtained
      : result.marksObtained;

  if (nextMarks > exam.maxMarks) {
    throw ApiError.badRequest(
      `Marks obtained (${nextMarks}) cannot exceed exam maximum marks (${exam.maxMarks}).`
    );
  }

  result.isAbsent = nextAbsent;
  result.marksObtained = nextMarks;
  result.grade = req.body.grade || ExamResult.calculateGrade(nextMarks, exam.maxMarks, nextAbsent);
  if (req.body.remarks !== undefined) result.remarks = req.body.remarks;
  result.gradedBy = req.user._id;
  await result.save();

  const populated = await result.populate(RESULT_POPULATE);

  if (result.isPublished) {
    try {
      await createAndEmitNotification({
        recipient: result.student,
        category: 'exam',
        severity: 'info',
        priority: 'high',
        eventKey: `exam:res-corr:${result._id}:${result.updatedAt.getTime()}`,
        relatedEntity: { model: 'ExamResult', id: result._id },
        title: `Published Result Updated: ${populated.course?.code || ''}`,
        message: `Your published result for ${exam.title} (${populated.course?.code || ''}) has been updated (${result.marksObtained}/${exam.maxMarks}, Grade ${result.grade}).`,
        link: '/portal/exams',
      });
    } catch {
      // Non-fatal
    }
  }

  return res.status(200).json({
    success: true,
    message: 'Exam result updated successfully.',
    data: populated,
  });
});

/**
 * DELETE /api/v1/exams/results/:resultId  (Admin only)
 */
const deleteExamResult = asyncHandler(async (req, res) => {
  const result = await ExamResult.findById(req.params.resultId);
  if (!result) {
    throw ApiError.notFound('Exam result not found.');
  }
  await result.deleteOne();

  return res.status(200).json({
    success: true,
    message: 'Exam result deleted successfully.',
  });
});

module.exports = {
  listExams,
  getExamById,
  createExam,
  updateExam,
  publishExamResults,
  deleteExam,
  getMyResults,
  getExamResults,
  addExamResult,
  addBulkExamResults,
  updateExamResult,
  deleteExamResult,
};
