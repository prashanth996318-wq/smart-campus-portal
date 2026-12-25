const TimetableSlot = require('../models/TimetableSlot');
const Course = require('../models/Course');
const User = require('../models/User');
const Department = require('../models/Department');
const StudentProfile = require('../models/StudentProfile');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { parsePagination, sendPaginatedResponse } = require('../utils/pagination');
const {
  dispatchToRecipients,
  findEligibleStudentsForCourse,
} = require('../services/notificationService');

const SLOT_POPULATE = [
  { path: 'course', select: 'code name semester credits' },
  { path: 'department', select: 'name code building' },
  { path: 'faculty', select: 'name email avatarUrl' },
];

const checkTimetableConflicts = async ({
  excludeId = null,
  dayOfWeek,
  startMinutes,
  endMinutes,
  faculty,
  room,
  department,
  semester,
  section,
}) => {
  const overlapQuery = {
    dayOfWeek: dayOfWeek.toLowerCase(),
    isActive: true,
    startMinutes: { $lt: endMinutes },
    endMinutes: { $gt: startMinutes },
  };
  if (excludeId) {
    overlapQuery._id = { $ne: excludeId };
  }

  const normalizedRoom = room.toUpperCase().trim();
  const normalizedSection = section.toUpperCase().trim();

  const [facultyConflict, roomConflict, groupConflict] = await Promise.all([
    TimetableSlot.findOne({ ...overlapQuery, faculty }).populate('course', 'code name'),
    TimetableSlot.findOne({ ...overlapQuery, room: normalizedRoom }).populate('course', 'code name'),
    TimetableSlot.findOne({
      ...overlapQuery,
      department,
      semester,
      section: normalizedSection,
    }).populate('course', 'code name'),
  ]);

  const conflicts = [];
  if (facultyConflict) {
    conflicts.push({
      field: 'faculty',
      message: `Faculty is already scheduled for ${facultyConflict.course?.code || 'another class'} (${facultyConflict.startTime}–${facultyConflict.endTime}, Room ${facultyConflict.room}).`,
      conflictingSlotId: facultyConflict._id,
    });
  }
  if (roomConflict) {
    conflicts.push({
      field: 'room',
      message: `Classroom ${normalizedRoom} is already occupied by ${roomConflict.course?.code || 'another class'} (${roomConflict.startTime}–${roomConflict.endTime}).`,
      conflictingSlotId: roomConflict._id,
    });
  }
  if (groupConflict) {
    conflicts.push({
      field: 'section',
      message: `This department/semester/section (${normalizedSection}) already has ${groupConflict.course?.code || 'another class'} (${groupConflict.startTime}–${groupConflict.endTime}).`,
      conflictingSlotId: groupConflict._id,
    });
  }

  if (conflicts.length > 0) {
    throw ApiError.conflict('Timetable scheduling conflict detected.', conflicts);
  }
};

const groupByDay = (slots) => {
  const grouped = {};
  for (const day of TimetableSlot.DAYS_OF_WEEK) {
    grouped[day] = [];
  }
  for (const slot of slots) {
    if (!grouped[slot.dayOfWeek]) grouped[slot.dayOfWeek] = [];
    grouped[slot.dayOfWeek].push(slot);
  }
  return grouped;
};

/**
 * GET /api/v1/timetable
 */
const listTimetable = asyncHandler(async (req, res) => {
  const { page, limit, skip, sort } = parsePagination(req.query, {
    allowedSortFields: ['dayOfWeek', 'startMinutes', 'room', 'semester', 'createdAt'],
    defaultSort: 'dayOfWeek startMinutes',
  });

  const filter = {};
  if (req.query.isActive !== undefined) {
    filter.isActive = req.query.isActive;
  } else if (req.user.role !== 'admin') {
    filter.isActive = true;
  }

  if (req.user.role === 'faculty') {
    if (req.query.faculty && String(req.query.faculty) !== String(req.user._id)) {
      throw ApiError.forbidden('Faculty can only view their own assigned timetable.');
    }
    filter.faculty = req.user._id;
  } else if (req.user.role === 'student') {
    const profile = await StudentProfile.findOne({ user: req.user._id });
    if (!profile || !profile.department) {
      return sendPaginatedResponse(res, { data: [], page, limit, total: 0 });
    }
    filter.department = profile.department;
    filter.semester = profile.semester;
    filter.section = profile.section;
  } else {
    if (req.query.department) filter.department = req.query.department;
    if (req.query.semester) filter.semester = req.query.semester;
    if (req.query.section) filter.section = req.query.section.toUpperCase();
    if (req.query.faculty) filter.faculty = req.query.faculty;
  }

  if (req.query.course) filter.course = req.query.course;
  if (req.query.dayOfWeek) filter.dayOfWeek = req.query.dayOfWeek;
  if (req.query.room) filter.room = req.query.room.toUpperCase();

  const [slots, total] = await Promise.all([
    TimetableSlot.find(filter).populate(SLOT_POPULATE).sort(sort).skip(skip).limit(limit),
    TimetableSlot.countDocuments(filter),
  ]);

  return sendPaginatedResponse(res, {
    data: slots,
    page,
    limit,
    total,
  });
});

/**
 * GET /api/v1/timetable/my
 * Weekly schedule grouped by day for authenticated Faculty or Student (or full active for Admin).
 */
const getMyTimetable = asyncHandler(async (req, res) => {
  const filter = { isActive: true };

  if (req.user.role === 'faculty') {
    filter.faculty = req.user._id;
  } else if (req.user.role === 'student') {
    const profile = await StudentProfile.findOne({ user: req.user._id });
    if (!profile || !profile.department) {
      return res.status(200).json({
        success: true,
        data: { schedule: groupByDay([]), slots: [] },
      });
    }
    filter.department = profile.department;
    filter.semester = profile.semester;
    filter.section = profile.section;
  }

  const slots = await TimetableSlot.find(filter)
    .populate(SLOT_POPULATE)
    .sort('dayOfWeek startMinutes');

  return res.status(200).json({
    success: true,
    data: {
      schedule: groupByDay(slots),
      slots,
    },
  });
});

/**
 * GET /api/v1/timetable/:id
 */
const getTimetableSlotById = asyncHandler(async (req, res) => {
  const slot = await TimetableSlot.findById(req.params.id).populate(SLOT_POPULATE);
  if (!slot) {
    throw ApiError.notFound('Timetable slot not found.');
  }

  if (req.user.role === 'faculty' && String(slot.faculty._id || slot.faculty) !== String(req.user._id)) {
    throw ApiError.forbidden('You can only view your own timetable slots.');
  }

  if (req.user.role === 'student') {
    const profile = await StudentProfile.findOne({ user: req.user._id });
    const deptId = String(slot.department._id || slot.department);
    if (
      !profile ||
      String(profile.department) !== deptId ||
      profile.semester !== slot.semester ||
      profile.section !== slot.section
    ) {
      throw ApiError.forbidden('You can only view timetable slots for your class.');
    }
  }

  return res.status(200).json({
    success: true,
    data: slot,
  });
});

/**
 * POST /api/v1/timetable  (Admin only)
 */
const createTimetableSlot = asyncHandler(async (req, res) => {
  const {
    course: courseId,
    department: deptOverride,
    semester: semOverride,
    section,
    faculty: facultyOverride,
    dayOfWeek,
    startTime,
    endTime,
    room,
    type,
    isActive,
  } = req.body;

  const startMinutes = TimetableSlot.timeToMinutes(startTime);
  const endMinutes = TimetableSlot.timeToMinutes(endTime);
  if (!Number.isFinite(startMinutes) || !Number.isFinite(endMinutes) || endMinutes <= startMinutes) {
    throw ApiError.badRequest('End time must be later than start time.');
  }

  const course = await Course.findById(courseId);
  if (!course) {
    throw ApiError.badRequest('Course not found.');
  }

  const department = deptOverride || course.department;
  const semester = semOverride || course.semester;
  const faculty = facultyOverride || course.faculty;

  if (!faculty) {
    throw ApiError.badRequest(
      'Faculty member is required (either pass faculty ID or assign one to the course first).'
    );
  }

  const [deptExists, facultyUser] = await Promise.all([
    Department.exists({ _id: department }),
    User.findById(faculty),
  ]);
  if (!deptExists) throw ApiError.badRequest('Department not found.');
  if (!facultyUser || facultyUser.role !== 'faculty') {
    throw ApiError.badRequest('Assigned faculty must be an existing user with role faculty.');
  }

  const activeFlag = isActive !== undefined ? isActive : true;
  if (activeFlag) {
    await checkTimetableConflicts({
      dayOfWeek,
      startMinutes,
      endMinutes,
      faculty,
      room,
      department,
      semester,
      section,
    });
  }

  const slot = await TimetableSlot.create({
    course: courseId,
    department,
    semester,
    section: section.toUpperCase(),
    faculty,
    dayOfWeek: dayOfWeek.toLowerCase(),
    startTime,
    endTime,
    startMinutes,
    endMinutes,
    room: room.toUpperCase(),
    type: type || 'lecture',
    isActive: activeFlag,
  });

  const populated = await slot.populate(SLOT_POPULATE);

  try {
    const stuIds = await findEligibleStudentsForCourse({
      courseDoc: course,
      departmentId: department,
      semester,
      section: slot.section,
    });
    await dispatchToRecipients({
      recipients: [...stuIds, faculty],
      category: 'timetable',
      severity: 'info',
      priority: 'normal',
      eventKeyPrefix: `tt:new:${slot._id}`,
      relatedEntity: { model: 'TimetableSlot', id: slot._id },
      title: `New Timetable Class: ${course.code}`,
      message: `${course.code} (${course.name}) scheduled on ${slot.dayOfWeek.toUpperCase()} ${slot.startTime}–${slot.endTime} in Room ${slot.room} (Sec ${slot.section}).`,
      link: '/portal/timetable',
    });
  } catch {
    // Non-fatal
  }

  return res.status(201).json({
    success: true,
    message: 'Timetable slot created successfully.',
    data: populated,
  });
});

/**
 * PATCH /api/v1/timetable/:id  (Admin only)
 */
const updateTimetableSlot = asyncHandler(async (req, res) => {
  const slot = await TimetableSlot.findById(req.params.id);
  if (!slot) {
    throw ApiError.notFound('Timetable slot not found.');
  }

  const nextCourseId = req.body.course || slot.course;
  const nextDepartment = req.body.department || slot.department;
  const nextSemester = req.body.semester !== undefined ? req.body.semester : slot.semester;
  const nextSection = (req.body.section || slot.section).toUpperCase();
  const nextFaculty = req.body.faculty || slot.faculty;
  const nextDay = (req.body.dayOfWeek || slot.dayOfWeek).toLowerCase();
  const nextStartTime = req.body.startTime || slot.startTime;
  const nextEndTime = req.body.endTime || slot.endTime;
  const nextRoom = (req.body.room || slot.room).toUpperCase();
  const nextIsActive = req.body.isActive !== undefined ? req.body.isActive : slot.isActive;

  const startMinutes = TimetableSlot.timeToMinutes(nextStartTime);
  const endMinutes = TimetableSlot.timeToMinutes(nextEndTime);
  if (!Number.isFinite(startMinutes) || !Number.isFinite(endMinutes) || endMinutes <= startMinutes) {
    throw ApiError.badRequest('End time must be later than start time.');
  }

  if (req.body.course) {
    const exists = await Course.exists({ _id: nextCourseId });
    if (!exists) throw ApiError.badRequest('Course not found.');
  }
  if (req.body.department) {
    const exists = await Department.exists({ _id: nextDepartment });
    if (!exists) throw ApiError.badRequest('Department not found.');
  }
  if (req.body.faculty) {
    const facultyUser = await User.findById(nextFaculty);
    if (!facultyUser || facultyUser.role !== 'faculty') {
      throw ApiError.badRequest('Assigned faculty must be an existing user with role faculty.');
    }
  }

  if (nextIsActive) {
    await checkTimetableConflicts({
      excludeId: slot._id,
      dayOfWeek: nextDay,
      startMinutes,
      endMinutes,
      faculty: nextFaculty,
      room: nextRoom,
      department: nextDepartment,
      semester: nextSemester,
      section: nextSection,
    });
  }

  const prevDay = slot.dayOfWeek;
  const prevStart = slot.startTime;
  const prevRoom = slot.room;
  const prevActive = slot.isActive;

  slot.course = nextCourseId;
  slot.department = nextDepartment;
  slot.semester = nextSemester;
  slot.section = nextSection;
  slot.faculty = nextFaculty;
  slot.dayOfWeek = nextDay;
  slot.startTime = nextStartTime;
  slot.endTime = nextEndTime;
  slot.startMinutes = startMinutes;
  slot.endMinutes = endMinutes;
  slot.room = nextRoom;
  if (req.body.type !== undefined) slot.type = req.body.type;
  slot.isActive = nextIsActive;

  await slot.save();
  const populated = await slot.populate(SLOT_POPULATE);

  try {
    const changed =
      prevDay !== slot.dayOfWeek ||
      prevStart !== slot.startTime ||
      prevRoom !== slot.room ||
      prevActive !== slot.isActive;
    if (changed) {
      const stuIds = await findEligibleStudentsForCourse({
        courseDoc: populated.course,
        departmentId: slot.department,
        semester: slot.semester,
        section: slot.section,
      });
      const cancelled = prevActive && !slot.isActive;
      const roomChanged = !cancelled && prevRoom !== slot.room && prevDay === slot.dayOfWeek && prevStart === slot.startTime;
      await dispatchToRecipients({
        recipients: [...stuIds, slot.faculty],
        category: 'timetable',
        severity: cancelled ? 'warning' : 'info',
        priority: cancelled ? 'high' : 'normal',
        eventKeyPrefix: `tt:upd:${slot._id}:${slot.updatedAt.getTime()}`,
        relatedEntity: { model: 'TimetableSlot', id: slot._id },
        title: cancelled
          ? `Class Cancelled: ${populated.course?.code || ''}`
          : roomChanged
          ? `Classroom Changed: ${populated.course?.code || ''}`
          : `Class Rescheduled: ${populated.course?.code || ''}`,
        message: cancelled
          ? `${populated.course?.code || 'Class'} (${slot.dayOfWeek.toUpperCase()} ${slot.startTime}) has been cancelled.`
          : `${populated.course?.code || 'Class'} updated to ${slot.dayOfWeek.toUpperCase()} ${slot.startTime}–${slot.endTime} in Room ${slot.room}.`,
        link: '/portal/timetable',
      });
    }
  } catch {
    // Non-fatal
  }

  return res.status(200).json({
    success: true,
    message: 'Timetable slot updated successfully.',
    data: populated,
  });
});

/**
 * DELETE /api/v1/timetable/:id  (Admin only)
 */
const deleteTimetableSlot = asyncHandler(async (req, res) => {
  const slot = await TimetableSlot.findById(req.params.id).populate('course', 'code name');
  if (!slot) {
    throw ApiError.notFound('Timetable slot not found.');
  }
  const snapshot = {
    id: slot._id,
    course: slot.course,
    department: slot.department,
    semester: slot.semester,
    section: slot.section,
    faculty: slot.faculty,
    dayOfWeek: slot.dayOfWeek,
    startTime: slot.startTime,
  };
  await slot.deleteOne();

  try {
    const stuIds = await findEligibleStudentsForCourse({
      courseDoc: snapshot.course,
      departmentId: snapshot.department,
      semester: snapshot.semester,
      section: snapshot.section,
    });
    await dispatchToRecipients({
      recipients: [...stuIds, snapshot.faculty],
      category: 'timetable',
      severity: 'warning',
      priority: 'high',
      eventKeyPrefix: `tt:del:${snapshot.id}:${Date.now()}`,
      relatedEntity: { model: 'TimetableSlot', id: snapshot.id },
      title: `Class Removed: ${snapshot.course?.code || ''}`,
      message: `${snapshot.course?.code || 'Class'} on ${snapshot.dayOfWeek.toUpperCase()} at ${snapshot.startTime} has been cancelled/removed.`,
      link: '/portal/timetable',
    });
  } catch {
    // Non-fatal
  }

  return res.status(200).json({
    success: true,
    message: 'Timetable slot deleted successfully.',
  });
});

module.exports = {
  listTimetable,
  getMyTimetable,
  getTimetableSlotById,
  createTimetableSlot,
  updateTimetableSlot,
  deleteTimetableSlot,
};
