const Department = require('../models/Department');
const Course = require('../models/Course');
const StudentProfile = require('../models/StudentProfile');
const FacultyProfile = require('../models/FacultyProfile');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { parsePagination, sendPaginatedResponse } = require('../utils/pagination');

/**
 * GET /api/v1/departments
 */
const listDepartments = asyncHandler(async (req, res) => {
  const { page, limit, skip, sort, searchRegex } = parsePagination(req.query, {
    allowedSortFields: ['name', 'code', 'building', 'createdAt', 'updatedAt'],
    defaultSort: 'name',
  });

  const filter = {};
  if (req.query.isActive !== undefined) {
    filter.isActive = req.query.isActive;
  }
  if (searchRegex) {
    filter.$or = [{ name: searchRegex }, { code: searchRegex }, { building: searchRegex }];
  }

  const [departments, total] = await Promise.all([
    Department.find(filter)
      .populate('headOfDepartment', 'name email role avatarUrl')
      .sort(sort)
      .skip(skip)
      .limit(limit),
    Department.countDocuments(filter),
  ]);

  return sendPaginatedResponse(res, {
    data: departments,
    page,
    limit,
    total,
  });
});

/**
 * GET /api/v1/departments/:id
 */
const getDepartmentById = asyncHandler(async (req, res) => {
  const department = await Department.findById(req.params.id).populate(
    'headOfDepartment',
    'name email role avatarUrl'
  );
  if (!department) {
    throw ApiError.notFound('Department not found.');
  }

  const [courseCount, studentCount, facultyCount] = await Promise.all([
    Course.countDocuments({ department: department._id, isActive: true }),
    StudentProfile.countDocuments({ department: department._id }),
    FacultyProfile.countDocuments({ department: department._id }),
  ]);

  return res.status(200).json({
    success: true,
    data: {
      ...department.toJSON(),
      stats: { courseCount, studentCount, facultyCount },
    },
  });
});

/**
 * POST /api/v1/departments  (Admin only)
 */
const createDepartment = asyncHandler(async (req, res) => {
  const { name, code, description, headOfDepartment, building, isActive } = req.body;

  if (headOfDepartment) {
    const hod = await User.findById(headOfDepartment);
    if (!hod || !['faculty', 'admin'].includes(hod.role)) {
      throw ApiError.badRequest('Head of Department must be an existing faculty or admin user.');
    }
  }

  const existing = await Department.findOne({
    $or: [{ code: code.toUpperCase() }, { name }],
  });
  if (existing) {
    throw ApiError.conflict('A department with this name or code already exists.');
  }

  const department = await Department.create({
    name,
    code,
    description: description || '',
    headOfDepartment: headOfDepartment || null,
    building: building || '',
    isActive: isActive !== undefined ? isActive : true,
  });

  const populated = await department.populate('headOfDepartment', 'name email role avatarUrl');

  return res.status(201).json({
    success: true,
    message: 'Department created successfully.',
    data: populated,
  });
});

/**
 * PATCH /api/v1/departments/:id  (Admin only)
 */
const updateDepartment = asyncHandler(async (req, res) => {
  const updates = { ...req.body };

  if (updates.headOfDepartment) {
    const hod = await User.findById(updates.headOfDepartment);
    if (!hod || !['faculty', 'admin'].includes(hod.role)) {
      throw ApiError.badRequest('Head of Department must be an existing faculty or admin user.');
    }
  }

  const department = await Department.findByIdAndUpdate(req.params.id, updates, {
    new: true,
    runValidators: true,
  }).populate('headOfDepartment', 'name email role avatarUrl');

  if (!department) {
    throw ApiError.notFound('Department not found.');
  }

  return res.status(200).json({
    success: true,
    message: 'Department updated successfully.',
    data: department,
  });
});

/**
 * DELETE /api/v1/departments/:id  (Admin only)
 */
const deleteDepartment = asyncHandler(async (req, res) => {
  const department = await Department.findById(req.params.id);
  if (!department) {
    throw ApiError.notFound('Department not found.');
  }

  const [courseCount, studentCount, facultyCount] = await Promise.all([
    Course.countDocuments({ department: department._id }),
    StudentProfile.countDocuments({ department: department._id }),
    FacultyProfile.countDocuments({ department: department._id }),
  ]);

  if (courseCount > 0 || studentCount > 0 || facultyCount > 0) {
    throw ApiError.conflict(
      `Cannot delete department while linked records exist (courses: ${courseCount}, students: ${studentCount}, faculty: ${facultyCount}). Reassign or deactivate it instead.`
    );
  }

  await department.deleteOne();

  return res.status(200).json({
    success: true,
    message: 'Department deleted successfully.',
  });
});

module.exports = {
  listDepartments,
  getDepartmentById,
  createDepartment,
  updateDepartment,
  deleteDepartment,
};
