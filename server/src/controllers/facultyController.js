const User = require('../models/User');
const Department = require('../models/Department');
const Course = require('../models/Course');
const FacultyProfile = require('../models/FacultyProfile');
const TimetableSlot = require('../models/TimetableSlot');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { escapeRegex, parsePagination, sendPaginatedResponse } = require('../utils/pagination');

const FACULTY_POPULATE = [
  { path: 'user', select: 'name email role avatarUrl isActive lastLogin createdAt' },
  { path: 'department', select: 'name code building' },
];

const findFacultyProfileByAnyId = async (id) => {
  let profile = await FacultyProfile.findById(id).populate(FACULTY_POPULATE);
  if (!profile) {
    profile = await FacultyProfile.findOne({ user: id }).populate(FACULTY_POPULATE);
  }
  return profile;
};

const attachAssignedCourses = async (profiles) => {
  const userIds = profiles.map((p) => p.user?._id || p.user);
  const courses = await Course.find({ faculty: { $in: userIds } })
    .select('code name semester credits department faculty isActive')
    .populate('department', 'name code');

  const courseMap = new Map();
  for (const c of courses) {
    const key = String(c.faculty);
    if (!courseMap.has(key)) courseMap.set(key, []);
    courseMap.get(key).push(c);
  }

  return profiles.map((p) => {
    const json = p.toJSON();
    const uid = String(p.user?._id || p.user);
    return {
      ...json,
      assignedCourses: courseMap.get(uid) || [],
    };
  });
};

const sanitizeForStudentView = (item) => ({
  _id: item._id,
  employeeId: item.employeeId,
  designation: item.designation,
  specialization: item.specialization,
  officeRoom: item.officeRoom,
  department: item.department,
  user: item.user
    ? {
        _id: item.user._id,
        name: item.user.name,
        email: item.user.email,
        avatarUrl: item.user.avatarUrl,
      }
    : null,
  assignedCourses: item.assignedCourses,
});

/**
 * GET /api/v1/faculty
 */
const listFaculty = asyncHandler(async (req, res) => {
  const { page, limit, skip, sort, searchRegex } = parsePagination(req.query, {
    allowedSortFields: ['employeeId', 'designation', 'joiningDate', 'createdAt'],
    defaultSort: '-createdAt',
  });

  const conditions = [];

  if (req.query.department) conditions.push({ department: req.query.department });
  if (req.query.designation) {
    conditions.push({ designation: new RegExp(escapeRegex(req.query.designation), 'i') });
  }
  if (req.query.isActive !== undefined && req.user.role === 'admin') {
    const userIds = await User.find({
      role: 'faculty',
      isActive: req.query.isActive,
    }).distinct('_id');
    conditions.push({ user: { $in: userIds } });
  }

  if (searchRegex) {
    const matchingUserIds = await User.find({
      role: 'faculty',
      $or: [{ name: searchRegex }, { email: searchRegex }],
    }).distinct('_id');

    conditions.push({
      $or: [
        { employeeId: searchRegex },
        { designation: searchRegex },
        { specialization: searchRegex },
        { user: { $in: matchingUserIds } },
      ],
    });
  }

  const filter = conditions.length > 0 ? { $and: conditions } : {};

  const [profiles, total] = await Promise.all([
    FacultyProfile.find(filter).populate(FACULTY_POPULATE).sort(sort).skip(skip).limit(limit),
    FacultyProfile.countDocuments(filter),
  ]);

  const enriched = await attachAssignedCourses(profiles);
  const data = req.user.role === 'student' ? enriched.map(sanitizeForStudentView) : enriched;

  return sendPaginatedResponse(res, {
    data,
    page,
    limit,
    total,
  });
});

/**
 * GET /api/v1/faculty/:id
 */
const getFacultyById = asyncHandler(async (req, res) => {
  const profile = await findFacultyProfileByAnyId(req.params.id);
  if (!profile) {
    throw ApiError.notFound('Faculty record not found.');
  }

  const [enriched] = await attachAssignedCourses([profile]);
  const data = req.user.role === 'student' ? sanitizeForStudentView(enriched) : enriched;

  return res.status(200).json({
    success: true,
    data,
  });
});

/**
 * POST /api/v1/faculty  (Admin only)
 */
const createFaculty = asyncHandler(async (req, res) => {
  const {
    name,
    email,
    password,
    employeeId,
    department,
    designation,
    specialization,
    phone,
    officeRoom,
    joiningDate,
    assignCourses,
  } = req.body;

  const existingUser = await User.findOne({ email });
  if (existingUser) {
    throw ApiError.conflict('An account with this email already exists.');
  }

  if (department) {
    const deptExists = await Department.exists({ _id: department });
    if (!deptExists) {
      throw ApiError.badRequest('Department not found.');
    }
  }

  if (Array.isArray(assignCourses) && assignCourses.length > 0) {
    const uniqueIds = [...new Set(assignCourses.map(String))];
    const count = await Course.countDocuments({ _id: { $in: uniqueIds } });
    if (count !== uniqueIds.length) {
      throw ApiError.badRequest('One or more assigned course IDs do not exist.');
    }
  }

  const user = await User.create({
    name,
    email,
    passwordHash: password,
    role: 'faculty',
    isActive: true,
  });

  let profile;
  try {
    profile = await FacultyProfile.create({
      user: user._id,
      employeeId: employeeId.toUpperCase(),
      department: department || null,
      designation: designation || 'Assistant Professor',
      specialization: specialization || '',
      phone: phone || '',
      officeRoom: officeRoom || '',
      joiningDate: joiningDate || new Date(),
    });
  } catch (err) {
    await User.findByIdAndDelete(user._id);
    throw err;
  }

  if (Array.isArray(assignCourses) && assignCourses.length > 0) {
    await Course.updateMany(
      { _id: { $in: assignCourses } },
      { $set: { faculty: user._id } }
    );
  }

  const populated = await FacultyProfile.findById(profile._id).populate(FACULTY_POPULATE);
  const [enriched] = await attachAssignedCourses([populated]);

  return res.status(201).json({
    success: true,
    message: 'Faculty account created successfully.',
    data: enriched,
  });
});

/**
 * PATCH /api/v1/faculty/:id  (Admin only)
 */
const updateFaculty = asyncHandler(async (req, res) => {
  const profile = await findFacultyProfileByAnyId(req.params.id);
  if (!profile) {
    throw ApiError.notFound('Faculty record not found.');
  }

  const { name, isActive, avatarUrl, ...profileUpdates } = req.body;

  if (profileUpdates.department) {
    const deptExists = await Department.exists({ _id: profileUpdates.department });
    if (!deptExists) {
      throw ApiError.badRequest('Department not found.');
    }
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
      ? await FacultyProfile.findByIdAndUpdate(profile._id, profileUpdates, {
          new: true,
          runValidators: true,
        }).populate(FACULTY_POPULATE)
      : await FacultyProfile.findById(profile._id).populate(FACULTY_POPULATE);

  const [enriched] = await attachAssignedCourses([updated]);

  return res.status(200).json({
    success: true,
    message: 'Faculty updated successfully.',
    data: enriched,
  });
});

/**
 * PATCH /api/v1/faculty/:id/courses  (Admin only)
 * mode: 'set' | 'add' | 'remove'
 */
const assignFacultyCourses = asyncHandler(async (req, res) => {
  const profile = await findFacultyProfileByAnyId(req.params.id);
  if (!profile) {
    throw ApiError.notFound('Faculty record not found.');
  }

  const { courseIds, mode } = req.body;
  const uniqueIds = [...new Set(courseIds.map(String))];
  const facultyUserId = profile.user._id || profile.user;

  if (uniqueIds.length > 0) {
    const count = await Course.countDocuments({ _id: { $in: uniqueIds } });
    if (count !== uniqueIds.length) {
      throw ApiError.badRequest('One or more specified course IDs do not exist.');
    }
  }

  if (mode === 'set') {
    await Course.updateMany(
      { faculty: facultyUserId, _id: { $nin: uniqueIds } },
      { $set: { faculty: null } }
    );
    if (uniqueIds.length > 0) {
      await Course.updateMany({ _id: { $in: uniqueIds } }, { $set: { faculty: facultyUserId } });
    }
  } else if (mode === 'add') {
    if (uniqueIds.length > 0) {
      await Course.updateMany({ _id: { $in: uniqueIds } }, { $set: { faculty: facultyUserId } });
    }
  } else if (mode === 'remove') {
    if (uniqueIds.length > 0) {
      await Course.updateMany(
        { _id: { $in: uniqueIds }, faculty: facultyUserId },
        { $set: { faculty: null } }
      );
    }
  }

  const [enriched] = await attachAssignedCourses([profile]);

  return res.status(200).json({
    success: true,
    message: 'Faculty course assignments updated successfully.',
    data: enriched,
  });
});

/**
 * DELETE /api/v1/faculty/:id  (Admin only)
 */
const deleteFaculty = asyncHandler(async (req, res) => {
  const profile = await findFacultyProfileByAnyId(req.params.id);
  if (!profile) {
    throw ApiError.notFound('Faculty record not found.');
  }

  const userId = profile.user._id || profile.user;
  const activeSlotCount = await TimetableSlot.countDocuments({ faculty: userId, isActive: true });
  if (activeSlotCount > 0) {
    throw ApiError.conflict(
      `Cannot delete faculty while assigned to ${activeSlotCount} active timetable slot(s). Reassign or remove those slots first.`
    );
  }

  await Promise.all([
    Course.updateMany({ faculty: userId }, { $set: { faculty: null } }),
    Department.updateMany({ headOfDepartment: userId }, { $set: { headOfDepartment: null } }),
    profile.deleteOne(),
    User.findByIdAndDelete(userId),
  ]);

  return res.status(200).json({
    success: true,
    message: 'Faculty account deleted successfully.',
  });
});

module.exports = {
  listFaculty,
  getFacultyById,
  createFaculty,
  updateFaculty,
  assignFacultyCourses,
  deleteFaculty,
};
