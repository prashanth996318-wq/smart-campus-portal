const User = require('../models/User');
const Department = require('../models/Department');
const Course = require('../models/Course');
const StudentProfile = require('../models/StudentProfile');
const Attendance = require('../models/Attendance');
const ExamResult = require('../models/ExamResult');
const FeeRecord = require('../models/FeeRecord');
const Event = require('../models/Event');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { parsePagination, sendPaginatedResponse } = require('../utils/pagination');

const STUDENT_POPULATE = [
  { path: 'user', select: 'name email role avatarUrl isActive lastLogin createdAt' },
  { path: 'department', select: 'name code building' },
  { path: 'courses', select: 'code name semester credits faculty' },
];

const findStudentProfileByAnyId = async (id) => {
  let profile = await StudentProfile.findById(id).populate(STUDENT_POPULATE);
  if (!profile) {
    profile = await StudentProfile.findOne({ user: id }).populate(STUDENT_POPULATE);
  }
  return profile;
};

const validateDepartmentAndCourses = async (department, courses) => {
  if (department) {
    const deptExists = await Department.exists({ _id: department });
    if (!deptExists) {
      throw ApiError.badRequest('Department not found.');
    }
  }
  if (Array.isArray(courses) && courses.length > 0) {
    const uniqueIds = [...new Set(courses.map(String))];
    const count = await Course.countDocuments({ _id: { $in: uniqueIds } });
    if (count !== uniqueIds.length) {
      throw ApiError.badRequest('One or more specified course IDs do not exist.');
    }
  }
};

const buildFacultyStudentScope = async (facultyUserId, requestedCourseId) => {
  const assignedCourses = await Course.find({ faculty: facultyUserId }).select(
    '_id department semester'
  );

  if (requestedCourseId) {
    const targetCourse = assignedCourses.find(
      (c) => String(c._id) === String(requestedCourseId)
    );
    if (!targetCourse) {
      throw ApiError.forbidden('You can only view students assigned to your own courses.');
    }
    return {
      $or: [
        { courses: targetCourse._id },
        { department: targetCourse.department, semester: targetCourse.semester },
      ],
    };
  }

  if (assignedCourses.length === 0) {
    return null;
  }

  const courseIds = assignedCourses.map((c) => c._id);
  const deptSemPairs = assignedCourses.map((c) => ({
    department: c.department,
    semester: c.semester,
  }));

  return {
    $or: [{ courses: { $in: courseIds } }, ...deptSemPairs],
  };
};

/**
 * GET /api/v1/students  (Admin: all, Faculty: assigned courses only)
 */
const listStudents = asyncHandler(async (req, res) => {
  const { page, limit, skip, sort, searchRegex } = parsePagination(req.query, {
    allowedSortFields: ['rollNumber', 'enrollmentNo', 'semester', 'batchYear', 'cgpa', 'createdAt'],
    defaultSort: '-createdAt',
  });

  const conditions = [];

  if (req.user.role === 'faculty') {
    const facultyScope = await buildFacultyStudentScope(req.user._id, req.query.course);
    if (!facultyScope) {
      return sendPaginatedResponse(res, { data: [], page, limit, total: 0 });
    }
    conditions.push(facultyScope);
  } else if (req.query.course) {
    const targetCourse = await Course.findById(req.query.course).select('department semester');
    if (!targetCourse) {
      throw ApiError.notFound('Course not found.');
    }
    conditions.push({
      $or: [
        { courses: targetCourse._id },
        { department: targetCourse.department, semester: targetCourse.semester },
      ],
    });
  }

  if (req.query.department) conditions.push({ department: req.query.department });
  if (req.query.semester) conditions.push({ semester: req.query.semester });
  if (req.query.section) conditions.push({ section: req.query.section.toUpperCase() });
  if (req.query.batchYear) conditions.push({ batchYear: req.query.batchYear });

  if (req.query.isActive !== undefined) {
    const userIds = await User.find({
      role: 'student',
      isActive: req.query.isActive,
    }).distinct('_id');
    conditions.push({ user: { $in: userIds } });
  }

  if (searchRegex) {
    const matchingUserIds = await User.find({
      role: 'student',
      $or: [{ name: searchRegex }, { email: searchRegex }],
    }).distinct('_id');

    conditions.push({
      $or: [
        { rollNumber: searchRegex },
        { enrollmentNo: searchRegex },
        { phone: searchRegex },
        { user: { $in: matchingUserIds } },
      ],
    });
  }

  const filter = conditions.length > 0 ? { $and: conditions } : {};

  const [students, total] = await Promise.all([
    StudentProfile.find(filter).populate(STUDENT_POPULATE).sort(sort).skip(skip).limit(limit),
    StudentProfile.countDocuments(filter),
  ]);

  return sendPaginatedResponse(res, {
    data: students,
    page,
    limit,
    total,
  });
});

/**
 * GET /api/v1/students/:id
 * Admin: any student | Faculty: only students in assigned courses | Student: own record only
 */
const getStudentById = asyncHandler(async (req, res) => {
  const profile = await findStudentProfileByAnyId(req.params.id);
  if (!profile) {
    throw ApiError.notFound('Student record not found.');
  }

  const profileUserId = String(profile.user._id || profile.user);

  if (req.user.role === 'student' && profileUserId !== String(req.user._id)) {
    throw ApiError.forbidden('Students can only access their own record.');
  }

  if (req.user.role === 'faculty') {
    const scope = await buildFacultyStudentScope(req.user._id);
    if (!scope) {
      throw ApiError.forbidden('You do not have access to this student record.');
    }
    const allowed = await StudentProfile.exists({ _id: profile._id, ...scope });
    if (!allowed) {
      throw ApiError.forbidden('You can only view students assigned to your courses.');
    }
  }

  return res.status(200).json({
    success: true,
    data: profile,
  });
});

/**
 * POST /api/v1/students  (Admin only)
 */
const createStudent = asyncHandler(async (req, res) => {
  const {
    name,
    email,
    password,
    rollNumber,
    enrollmentNo,
    department,
    courses,
    semester,
    section,
    batchYear,
    phone,
    dateOfBirth,
    gender,
    guardianName,
    guardianPhone,
    address,
    cgpa,
  } = req.body;

  const existingUser = await User.findOne({ email });
  if (existingUser) {
    throw ApiError.conflict('An account with this email already exists.');
  }

  await validateDepartmentAndCourses(department, courses);

  const user = await User.create({
    name,
    email,
    passwordHash: password,
    role: 'student',
    isActive: true,
  });

  let profile;
  try {
    profile = await StudentProfile.create({
      user: user._id,
      rollNumber: rollNumber.toUpperCase(),
      enrollmentNo: enrollmentNo.toUpperCase(),
      department: department || null,
      courses: courses ? [...new Set(courses)] : [],
      semester: semester || 1,
      section: section ? section.toUpperCase() : 'A',
      batchYear: batchYear || new Date().getFullYear(),
      phone: phone || '',
      dateOfBirth: dateOfBirth || null,
      gender: gender || '',
      guardianName: guardianName || '',
      guardianPhone: guardianPhone || '',
      address: address || '',
      cgpa: cgpa !== undefined ? cgpa : 0,
    });
  } catch (err) {
    await User.findByIdAndDelete(user._id);
    throw err;
  }

  const populated = await StudentProfile.findById(profile._id).populate(STUDENT_POPULATE);

  return res.status(201).json({
    success: true,
    message: 'Student created successfully.',
    data: populated,
  });
});

/**
 * PATCH /api/v1/students/:id  (Admin only)
 */
const updateStudent = asyncHandler(async (req, res) => {
  const profile = await findStudentProfileByAnyId(req.params.id);
  if (!profile) {
    throw ApiError.notFound('Student record not found.');
  }

  const { name, isActive, avatarUrl, ...profileUpdates } = req.body;

  await validateDepartmentAndCourses(profileUpdates.department, profileUpdates.courses);

  if (Array.isArray(profileUpdates.courses)) {
    profileUpdates.courses = [...new Set(profileUpdates.courses)];
  }

  const userUpdates = {};
  if (name !== undefined) userUpdates.name = name;
  if (isActive !== undefined) userUpdates.isActive = isActive;
  if (avatarUrl !== undefined) userUpdates.avatarUrl = avatarUrl;

  if (Object.keys(userUpdates).length > 0) {
    await User.findByIdAndUpdate(profile.user._id || profile.user, userUpdates, {
      runValidators: true,
    });
  }

  const updated =
    Object.keys(profileUpdates).length > 0
      ? await StudentProfile.findByIdAndUpdate(profile._id, profileUpdates, {
          new: true,
          runValidators: true,
        }).populate(STUDENT_POPULATE)
      : await StudentProfile.findById(profile._id).populate(STUDENT_POPULATE);

  return res.status(200).json({
    success: true,
    message: 'Student updated successfully.',
    data: updated,
  });
});

/**
 * DELETE /api/v1/students/:id  (Admin only)
 */
const deleteStudent = asyncHandler(async (req, res) => {
  const profile = await findStudentProfileByAnyId(req.params.id);
  if (!profile) {
    throw ApiError.notFound('Student record not found.');
  }

  const userId = profile.user._id || profile.user;

  const paidFeeCount = await FeeRecord.countDocuments({
    student: userId,
    paidAmount: { $gt: 0 },
  });
  if (paidFeeCount > 0) {
    throw ApiError.conflict(
      `Cannot delete student with ${paidFeeCount} paid fee record(s). Suspend the account instead to preserve financial audit history.`
    );
  }

  await Promise.all([
    Attendance.deleteMany({ student: userId }),
    ExamResult.deleteMany({ student: userId }),
    FeeRecord.deleteMany({ student: userId, paidAmount: 0 }),
    Event.updateMany({ registeredUsers: userId }, { $pull: { registeredUsers: userId } }),
    profile.deleteOne(),
    User.findByIdAndDelete(userId),
  ]);

  return res.status(200).json({
    success: true,
    message: 'Student and linked academic records deleted successfully.',
  });
});

module.exports = {
  listStudents,
  getStudentById,
  createStudent,
  updateStudent,
  deleteStudent,
  buildFacultyStudentScope,
};
