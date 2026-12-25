const Notice = require('../models/Notice');
const Department = require('../models/Department');
const StudentProfile = require('../models/StudentProfile');
const FacultyProfile = require('../models/FacultyProfile');
const User = require('../models/User');
const Notification = require('../models/Notification');
const NotificationOutbox = require('../models/NotificationOutbox');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { parsePagination, sendPaginatedResponse } = require('../utils/pagination');
const { dispatchToRecipients } = require('../services/notificationService');

const isNoticeLiveNow = (notice, now = new Date()) => {
  if (!notice?.isPublished) return false;
  if (notice.publishedAt && new Date(notice.publishedAt).getTime() > now.getTime()) return false;
  if (notice.expiresAt && new Date(notice.expiresAt).getTime() < now.getTime()) return false;
  return true;
};

const withdrawNoticeNotifications = async (noticeId) => {
  await Promise.all([
    Notification.deleteMany({ 'relatedEntity.model': 'Notice', 'relatedEntity.id': noticeId }),
    NotificationOutbox.deleteMany({ 'payload.relatedEntity.model': 'Notice', 'payload.relatedEntity.id': noticeId }),
  ]);
};

const resolveNoticeRecipients = async (notice) => {
  const roles = Array.isArray(notice.targetRoles) && notice.targetRoles.length > 0
    ? notice.targetRoles
    : ['admin', 'faculty', 'student'];
  const deptId = notice.department?._id || notice.department || null;

  if (!deptId) {
    const userQuery = { role: { $in: roles }, isActive: true };
    if (process.env.TEST_ISOLATE_BROADCASTS === '1') {
      userQuery.email = /^(?:p3_|p14\.|p15\.|p16\.|p17\.|p17b\.|qa\.)/i;
    }
    return User.find(userQuery).distinct('_id');
  }

  const recipientSets = [];
  if (roles.includes('student')) {
    recipientSets.push(await StudentProfile.find({ department: deptId }).distinct('user'));
  }
  if (roles.includes('faculty')) {
    recipientSets.push(await FacultyProfile.find({ department: deptId }).distinct('user'));
  }
  if (roles.includes('admin')) {
    recipientSets.push(await User.find({ role: 'admin', isActive: true }).distinct('_id'));
  }
  return recipientSets.flat();
};

const NOTICE_POPULATE = [
  { path: 'department', select: 'name code' },
  { path: 'publishedBy', select: 'name email role' },
];

const getUserDepartmentId = async (user) => {
  if (user.role === 'student') {
    const p = await StudentProfile.findOne({ user: user._id }).select('department');
    return p?.department || null;
  }
  if (user.role === 'faculty') {
    const p = await FacultyProfile.findOne({ user: user._id }).select('department');
    return p?.department || null;
  }
  return null;
};

/**
 * GET /api/v1/notices
 */
const listNotices = asyncHandler(async (req, res) => {
  const { page, limit, skip, sort, searchRegex } = parsePagination(req.query, {
    allowedSortFields: ['publishedAt', 'expiresAt', 'priority', 'category', 'isPinned', 'createdAt'],
    defaultSort: '-isPinned -publishedAt -createdAt',
  });

  const conditions = [];

  if (req.user.role !== 'admin') {
    const now = new Date();
    const userDept = await getUserDepartmentId(req.user);
    conditions.push({ isPublished: true });
    conditions.push({ targetRoles: req.user.role });
    conditions.push({
      $or: [{ publishedAt: null }, { publishedAt: { $lte: now } }],
    });
    conditions.push({
      $or: [{ expiresAt: null }, { expiresAt: { $gte: now } }],
    });
    conditions.push({
      $or: [{ department: null }, ...(userDept ? [{ department: userDept }] : [])],
    });
  } else {
    if (req.query.isPublished !== undefined) {
      conditions.push({ isPublished: req.query.isPublished });
    }
    if (!req.query.includeExpired && req.query.includeExpired !== undefined) {
      conditions.push({
        $or: [{ expiresAt: null }, { expiresAt: { $gte: new Date() } }],
      });
    }
  }

  if (req.query.category) conditions.push({ category: req.query.category });
  if (req.query.priority) conditions.push({ priority: req.query.priority });

  if (req.query.startDate || req.query.endDate) {
    const dateCond = {};
    if (req.query.startDate) dateCond.$gte = new Date(req.query.startDate);
    if (req.query.endDate) dateCond.$lte = new Date(req.query.endDate);
    conditions.push({ publishedAt: dateCond });
  }

  if (searchRegex) {
    conditions.push({ $or: [{ title: searchRegex }, { description: searchRegex }] });
  }

  const filter = conditions.length > 0 ? { $and: conditions } : {};

  const [notices, total] = await Promise.all([
    Notice.find(filter).populate(NOTICE_POPULATE).sort(sort).skip(skip).limit(limit),
    Notice.countDocuments(filter),
  ]);

  return sendPaginatedResponse(res, { data: notices, page, limit, total });
});

/**
 * GET /api/v1/notices/:id
 */
const getNoticeById = asyncHandler(async (req, res) => {
  const notice = await Notice.findById(req.params.id).populate(NOTICE_POPULATE);
  if (!notice) {
    throw ApiError.notFound('Notice not found.');
  }

  if (req.user.role !== 'admin') {
    const isFuture = notice.publishedAt && notice.publishedAt.getTime() > Date.now();
    const isExpired = notice.expiresAt && notice.expiresAt.getTime() < Date.now();
    if (!notice.isPublished || isFuture || isExpired || !notice.targetRoles.includes(req.user.role)) {
      throw ApiError.forbidden('You do not have access to this notice.');
    }
    if (notice.department) {
      const userDept = await getUserDepartmentId(req.user);
      if (!userDept || String(userDept) !== String(notice.department._id || notice.department)) {
        throw ApiError.forbidden('This notice is targeted to another department.');
      }
    }
  }

  return res.status(200).json({
    success: true,
    data: notice,
  });
});

/**
 * POST /api/v1/notices  (Admin only)
 */
const createNotice = asyncHandler(async (req, res) => {
  const {
    title,
    description,
    category,
    priority,
    targetRoles,
    department,
    isPinned,
    isPublished = false,
    publishedAt,
    expiresAt,
  } = req.body;

  if (department) {
    const exists = await Department.exists({ _id: department });
    if (!exists) throw ApiError.badRequest('Department not found.');
  }

  const resolvedPublishedAt = isPublished
    ? publishedAt
      ? new Date(publishedAt)
      : new Date()
    : null;

  const resolvedExpiresAt = expiresAt ? new Date(expiresAt) : null;
  if (resolvedPublishedAt && resolvedExpiresAt && resolvedExpiresAt < resolvedPublishedAt) {
    throw ApiError.badRequest('Expiry date must be later than publication date.');
  }

  const notice = await Notice.create({
    title,
    description,
    category: category || 'general',
    priority: priority || 'normal',
    targetRoles: targetRoles || ['admin', 'faculty', 'student'],
    department: department || null,
    isPinned: Boolean(isPinned),
    isPublished: Boolean(isPublished),
    publishedAt: resolvedPublishedAt,
    expiresAt: resolvedExpiresAt,
    publishedBy: req.user._id,
  });

  const populated = await notice.populate(NOTICE_POPULATE);

  if (isNoticeLiveNow(notice)) {
    try {
      const recipients = await resolveNoticeRecipients(notice);
      await dispatchToRecipients({
        recipients,
        category: 'notice',
        severity: notice.priority === 'urgent' || notice.priority === 'high' ? 'warning' : 'info',
        priority: notice.priority || 'normal',
        eventKeyPrefix: `notice:pub:${notice._id}`,
        relatedEntity: { model: 'Notice', id: notice._id },
        title: `Notice Published: ${notice.title}`,
        message: `${notice.title} (${notice.category.toUpperCase()}) — ${notice.description.slice(0, 140)}`,
        link: '/portal/notices',
      });
    } catch {
      // Non-fatal
    }
  }

  return res.status(201).json({
    success: true,
    message: isPublished ? 'Notice created and published.' : 'Notice saved as draft.',
    data: populated,
  });
});

/**
 * PATCH /api/v1/notices/:id  (Admin only)
 */
const updateNotice = asyncHandler(async (req, res) => {
  const notice = await Notice.findById(req.params.id);
  if (!notice) {
    throw ApiError.notFound('Notice not found.');
  }

  const updates = { ...req.body };
  if (updates.department) {
    const exists = await Department.exists({ _id: updates.department });
    if (!exists) throw ApiError.badRequest('Department not found.');
  }

  if (updates.publishedAt !== undefined) {
    updates.publishedAt = updates.publishedAt ? new Date(updates.publishedAt) : null;
  }
  if (updates.expiresAt !== undefined) {
    updates.expiresAt = updates.expiresAt ? new Date(updates.expiresAt) : null;
  }

  const wasPublished = notice.isPublished;
  const wasLive = isNoticeLiveNow(notice);

  Object.assign(notice, updates);
  if (notice.isPublished && !notice.publishedAt) {
    notice.publishedAt = new Date();
  }
  if (notice.publishedAt && notice.expiresAt && notice.expiresAt < notice.publishedAt) {
    throw ApiError.badRequest('Expiry date must be later than publication date.');
  }

  await notice.save();
  const populated = await notice.populate(NOTICE_POPULATE);

  if (wasPublished && !notice.isPublished) {
    await withdrawNoticeNotifications(notice._id).catch(() => {});
  } else if (isNoticeLiveNow(notice)) {
    try {
      const recipients = await resolveNoticeRecipients(notice);
      await dispatchToRecipients({
        recipients,
        category: 'notice',
        severity: notice.priority === 'urgent' || notice.priority === 'high' ? 'warning' : 'info',
        priority: notice.priority || 'normal',
        eventKeyPrefix: wasLive
          ? `notice:upd:${notice._id}:${notice.updatedAt.getTime()}`
          : `notice:pub:${notice._id}`,
        relatedEntity: { model: 'Notice', id: notice._id },
        title: wasLive ? `Notice Update: ${notice.title}` : `Notice Published: ${notice.title}`,
        message: wasLive
          ? `${notice.title} has been updated (${notice.category.toUpperCase()}).`
          : `${notice.title} (${notice.category.toUpperCase()}) — ${notice.description.slice(0, 140)}`,
        link: '/portal/notices',
      });
    } catch {
      // Non-fatal
    }
  }

  return res.status(200).json({
    success: true,
    message: 'Notice updated successfully.',
    data: populated,
  });
});

/**
 * PATCH /api/v1/notices/:id/publish  (Admin only)
 */
const publishNotice = asyncHandler(async (req, res) => {
  const notice = await Notice.findById(req.params.id);
  if (!notice) {
    throw ApiError.notFound('Notice not found.');
  }

  const wasLive = isNoticeLiveNow(notice);
  notice.isPublished = true;
  notice.publishedAt = notice.publishedAt || new Date();
  await notice.save();

  const populated = await notice.populate(NOTICE_POPULATE);

  if (!wasLive && isNoticeLiveNow(notice)) {
    try {
      const recipients = await resolveNoticeRecipients(notice);
      await dispatchToRecipients({
        recipients,
        category: 'notice',
        severity: notice.priority === 'urgent' || notice.priority === 'high' ? 'warning' : 'info',
        priority: notice.priority || 'normal',
        eventKeyPrefix: `notice:pub:${notice._id}`,
        relatedEntity: { model: 'Notice', id: notice._id },
        title: `Notice Published: ${notice.title}`,
        message: `${notice.title} (${notice.category.toUpperCase()}) — ${notice.description.slice(0, 140)}`,
        link: '/portal/notices',
      });
    } catch {
      // Non-fatal
    }
  }

  return res.status(200).json({
    success: true,
    message: 'Notice published successfully.',
    data: populated,
  });
});

/**
 * DELETE /api/v1/notices/:id  (Admin only)
 */
const deleteNotice = asyncHandler(async (req, res) => {
  const notice = await Notice.findById(req.params.id);
  if (!notice) {
    throw ApiError.notFound('Notice not found.');
  }
  await notice.deleteOne();

  return res.status(200).json({
    success: true,
    message: 'Notice deleted successfully.',
  });
});

module.exports = {
  listNotices,
  getNoticeById,
  createNotice,
  updateNotice,
  publishNotice,
  deleteNotice,
};
