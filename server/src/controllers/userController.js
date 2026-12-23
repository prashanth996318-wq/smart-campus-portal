const User = require('../models/User');
const StudentProfile = require('../models/StudentProfile');
const FacultyProfile = require('../models/FacultyProfile');
const Course = require('../models/Course');
const Department = require('../models/Department');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { parsePagination, sendPaginatedResponse } = require('../utils/pagination');

const countActiveAdmins = (excludeUserId = null) =>
  User.countDocuments({
    role: 'admin',
    isActive: true,
    ...(excludeUserId ? { _id: { $ne: excludeUserId } } : {}),
  });

/**
 * GET /api/v1/users  (Admin only)
 */
const listUsers = asyncHandler(async (req, res) => {
  const { page, limit, skip, sort, searchRegex } = parsePagination(req.query, {
    allowedSortFields: ['name', 'email', 'role', 'isActive', 'lastLogin', 'createdAt'],
    defaultSort: '-createdAt',
  });

  const filter = {};
  if (req.query.role) filter.role = req.query.role;
  if (req.query.isActive !== undefined) filter.isActive = req.query.isActive;
  if (searchRegex) {
    filter.$or = [{ name: searchRegex }, { email: searchRegex }];
  }

  const [users, total] = await Promise.all([
    User.find(filter).sort(sort).skip(skip).limit(limit),
    User.countDocuments(filter),
  ]);

  return sendPaginatedResponse(res, {
    data: users.map((u) => u.toJSON()),
    page,
    limit,
    total,
  });
});

/**
 * GET /api/v1/users/:id  (Admin only)
 */
const getUserById = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) {
    throw ApiError.notFound('User not found.');
  }

  let profile = null;
  if (user.role === 'student') {
    profile = await StudentProfile.findOne({ user: user._id }).populate('department', 'name code');
  } else if (user.role === 'faculty') {
    profile = await FacultyProfile.findOne({ user: user._id }).populate('department', 'name code');
  }

  return res.status(200).json({
    success: true,
    data: {
      user: user.toJSON(),
      profile,
    },
  });
});

/**
 * POST /api/v1/users  (Admin only)
 */
const createUser = asyncHandler(async (req, res) => {
  const { name, email, password, role, isActive = true, avatarUrl = '' } = req.body;

  const existing = await User.findOne({ email });
  if (existing) {
    throw ApiError.conflict('An account with this email address already exists.');
  }

  const user = await User.create({
    name,
    email,
    passwordHash: password,
    role,
    isActive,
    avatarUrl,
  });

  return res.status(201).json({
    success: true,
    message: 'User created successfully.',
    data: user.toJSON(),
  });
});

/**
 * PATCH /api/v1/users/:id  (Admin only)
 * Prevents demotion or deactivation of the last active administrator.
 */
const updateUser = asyncHandler(async (req, res) => {
  const target = await User.findById(req.params.id).select('+refreshTokenHash');
  if (!target) {
    throw ApiError.notFound('User not found.');
  }

  const nextRole = req.body.role !== undefined ? req.body.role : target.role;
  const nextActive = req.body.isActive !== undefined ? req.body.isActive : target.isActive;

  const losingAdminAccess =
    target.role === 'admin' && target.isActive && (nextRole !== 'admin' || !nextActive);

  if (losingAdminAccess) {
    const otherActiveAdmins = await countActiveAdmins(target._id);
    if (otherActiveAdmins === 0) {
      throw ApiError.conflict(
        'Cannot demote or deactivate the last active administrator account.'
      );
    }
  }

  if (req.body.name !== undefined) target.name = req.body.name;
  if (req.body.avatarUrl !== undefined) target.avatarUrl = req.body.avatarUrl;

  const securityChanged = target.role !== nextRole || target.isActive !== nextActive;
  target.role = nextRole;
  target.isActive = nextActive;

  if (securityChanged) {
    // Revoke refresh session so role/status changes take effect cleanly
    target.refreshTokenHash = null;
  }

  await target.save();

  return res.status(200).json({
    success: true,
    message: 'User updated successfully.',
    data: target.toJSON(),
  });
});

/**
 * DELETE /api/v1/users/:id  (Admin only)
 * Prevents deleting yourself or the last active administrator.
 */
const deleteUser = asyncHandler(async (req, res) => {
  const target = await User.findById(req.params.id);
  if (!target) {
    throw ApiError.notFound('User not found.');
  }

  if (String(target._id) === String(req.user._id)) {
    throw ApiError.badRequest('You cannot delete your own administrator account.');
  }

  if (target.role === 'admin' && target.isActive) {
    const otherActiveAdmins = await countActiveAdmins(target._id);
    if (otherActiveAdmins === 0) {
      throw ApiError.conflict('Cannot delete the last active administrator account.');
    }
  }

  await Promise.all([
    StudentProfile.deleteOne({ user: target._id }),
    FacultyProfile.deleteOne({ user: target._id }),
    Course.updateMany({ faculty: target._id }, { $set: { faculty: null } }),
    Department.updateMany({ headOfDepartment: target._id }, { $set: { headOfDepartment: null } }),
    target.deleteOne(),
  ]);

  return res.status(200).json({
    success: true,
    message: 'User deleted successfully.',
  });
});

module.exports = {
  listUsers,
  getUserById,
  createUser,
  updateUser,
  deleteUser,
};
