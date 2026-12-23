const Course = require('../models/Course');
const Department = require('../models/Department');
const User = require('../models/User');
const StudentProfile = require('../models/StudentProfile');
const Attendance = require('../models/Attendance');
const TimetableSlot = require('../models/TimetableSlot');
const Exam = require('../models/Exam');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { parsePagination, sendPaginatedResponse } = require('../utils/pagination');

const COURSE_POPULATE = [
  { path: 'department', select: 'name code building' },
  { path: 'faculty', select: 'name email role avatarUrl' },
];

/**
 * GET /api/v1/courses
 */
const listCourses = asyncHandler(async (req, res) => {
  const { page, limit, skip, sort, searchRegex } = parsePagination(req.query, {
    allowedSortFields: ['code', 'name', 'semester', 'credits', 'createdAt', 'updatedAt'],
    defaultSort: 'semester code',
  });

  const filter = {};
  if (req.query.department) filter.department = req.query.department;
  if (req.query.semester) filter.semester = req.query.semester;
  if (req.query.faculty) filter.faculty = req.query.faculty;
  if (req.query.isActive !== undefined) filter.isActive = req.query.isActive;
  if (searchRegex) {
    filter.$or = [{ code: searchRegex }, { name: searchRegex }, { description: searchRegex }];
  }

  if (req.query.mine) {
    if (req.user.role === 'faculty') {
      filter.faculty = req.user._id;
    } else if (req.user.role === 'student') {
      const profile = await StudentProfile.findOne({ user: req.user._id });
      if (!profile) {
        return sendPaginatedResponse(res, { data: [], page, limit, total: 0 });
      }
      const conditions = [];
      if (profile.courses && profile.courses.length > 0) {
        conditions.push({ _id: { $in: profile.courses } });
      }
      if (profile.department) {
        conditions.push({ department: profile.department, semester: profile.semester });
      }
      if (conditions.length === 0) {
        return sendPaginatedResponse(res, { data: [], page, limit, total: 0 });
      }
      filter.$and = [...(filter.$and || []), { $or: conditions }];
    }
  }

  const [courses, total] = await Promise.all([
    Course.find(filter).populate(COURSE_POPULATE).sort(sort).skip(skip).limit(limit),
    Course.countDocuments(filter),
  ]);

  return sendPaginatedResponse(res, {
    data: courses,
    page,
    limit,
    total,
  });
});

/**
 * GET /api/v1/courses/:id
 */
const getCourseById = asyncHandler(async (req, res) => {
  const course = await Course.findById(req.params.id).populate(COURSE_POPULATE);
  if (!course) {
    throw ApiError.notFound('Course not found.');
  }

  const enrolledCount = await StudentProfile.countDocuments({
    $or: [
      { courses: course._id },
      { department: course.department._id || course.department, semester: course.semester },
    ],
  });

  return res.status(200).json({
    success: true,
    data: {
      ...course.toJSON(),
      enrolledCount,
    },
  });
});

/**
 * POST /api/v1/courses  (Admin only)
 */
const createCourse = asyncHandler(async (req, res) => {
  const { code, name, department, semester, credits, faculty, description, isActive } = req.body;

  const deptExists = await Department.exists({ _id: department });
  if (!deptExists) {
    throw ApiError.badRequest('Department not found.');
  }

  if (faculty) {
    const facultyUser = await User.findById(faculty);
    if (!facultyUser || facultyUser.role !== 'faculty') {
      throw ApiError.badRequest('Assigned faculty must be an existing user with role faculty.');
    }
  }

  const existing = await Course.findOne({ code: code.toUpperCase() });
  if (existing) {
    throw ApiError.conflict(`A course with code '${code.toUpperCase()}' already exists.`);
  }

  const course = await Course.create({
    code,
    name,
    department,
    semester,
    credits,
    faculty: faculty || null,
    description: description || '',
    isActive: isActive !== undefined ? isActive : true,
  });

  const populated = await course.populate(COURSE_POPULATE);

  return res.status(201).json({
    success: true,
    message: 'Course created successfully.',
    data: populated,
  });
});

/**
 * PATCH /api/v1/courses/:id  (Admin only)
 */
const updateCourse = asyncHandler(async (req, res) => {
  const updates = { ...req.body };

  if (updates.department) {
    const deptExists = await Department.exists({ _id: updates.department });
    if (!deptExists) {
      throw ApiError.badRequest('Department not found.');
    }
  }

  if (updates.faculty) {
    const facultyUser = await User.findById(updates.faculty);
    if (!facultyUser || facultyUser.role !== 'faculty') {
      throw ApiError.badRequest('Assigned faculty must be an existing user with role faculty.');
    }
  }

  const course = await Course.findByIdAndUpdate(req.params.id, updates, {
    new: true,
    runValidators: true,
  }).populate(COURSE_POPULATE);

  if (!course) {
    throw ApiError.notFound('Course not found.');
  }

  return res.status(200).json({
    success: true,
    message: 'Course updated successfully.',
    data: course,
  });
});

/**
 * DELETE /api/v1/courses/:id  (Admin only)
 */
const deleteCourse = asyncHandler(async (req, res) => {
  const course = await Course.findById(req.params.id);
  if (!course) {
    throw ApiError.notFound('Course not found.');
  }

  const [attendanceCount, timetableCount, examCount] = await Promise.all([
    Attendance.countDocuments({ course: course._id }),
    TimetableSlot.countDocuments({ course: course._id }),
    Exam.countDocuments({ course: course._id }),
  ]);

  if (attendanceCount > 0 || timetableCount > 0 || examCount > 0) {
    throw ApiError.conflict(
      `Cannot delete course while academic records exist (attendance: ${attendanceCount}, timetable: ${timetableCount}, exams: ${examCount}). Deactivate it instead.`
    );
  }

  await Promise.all([
    StudentProfile.updateMany({ courses: course._id }, { $pull: { courses: course._id } }),
    course.deleteOne(),
  ]);

  return res.status(200).json({
    success: true,
    message: 'Course deleted successfully.',
  });
});

module.exports = {
  listCourses,
  getCourseById,
  createCourse,
  updateCourse,
  deleteCourse,
};
