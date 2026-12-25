const Notification = require('../models/Notification');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { parsePagination } = require('../utils/pagination');
const { reconcilePendingOutbox } = require('../services/notificationService');
const { runReminderCatchUpForUser } = require('../services/reminderService');

/**
 * GET /api/v1/notifications
 */
const listNotifications = asyncHandler(async (req, res) => {
  await reconcilePendingOutbox(req.user._id);
  const { page, limit, skip, searchRegex } = parsePagination(req.query, {
    allowedSortFields: ['createdAt'],
    defaultSort: '-createdAt',
  });

  const filter = { recipient: req.user._id };
  if (req.query.category) filter.category = req.query.category;
  if (req.query.priority) filter.priority = req.query.priority;
  if (req.query.isRead === 'true') filter.isRead = true;
  if (req.query.isRead === 'false') filter.isRead = false;
  if (searchRegex) {
    filter.$or = [{ title: searchRegex }, { message: searchRegex }];
  }

  const [items, total, unreadCount] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Notification.countDocuments(filter),
    Notification.countDocuments({ recipient: req.user._id, isRead: false }),
  ]);

  return res.status(200).json({
    success: true,
    data: items,
    unreadCount,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
});

/**
 * GET /api/v1/notifications/unread-count
 */
const getUnreadCount = asyncHandler(async (req, res) => {
  await reconcilePendingOutbox(req.user._id);
  const unreadCount = await Notification.countDocuments({
    recipient: req.user._id,
    isRead: false,
  });

  return res.status(200).json({
    success: true,
    data: { unreadCount },
  });
});

/**
 * PATCH /api/v1/notifications/:id/read
 */
const markAsRead = asyncHandler(async (req, res) => {
  const notification = await Notification.findOneAndUpdate(
    { _id: req.params.id, recipient: req.user._id },
    { $set: { isRead: true, readAt: new Date() } },
    { new: true }
  );

  if (!notification) {
    throw ApiError.notFound('Notification not found.');
  }

  const unreadCount = await Notification.countDocuments({
    recipient: req.user._id,
    isRead: false,
  });

  return res.status(200).json({
    success: true,
    message: 'Notification marked as read.',
    data: notification,
    unreadCount,
  });
});

/**
 * PATCH /api/v1/notifications/read-all
 */
const markAllAsRead = asyncHandler(async (req, res) => {
  const result = await Notification.updateMany(
    { recipient: req.user._id, isRead: false },
    { $set: { isRead: true, readAt: new Date() } }
  );

  return res.status(200).json({
    success: true,
    message: 'All notifications marked as read.',
    data: { modifiedCount: result.modifiedCount || 0, unreadCount: 0 },
  });
});

/**
 * DELETE /api/v1/notifications/:id
 */
const deleteNotification = asyncHandler(async (req, res) => {
  const deleted = await Notification.findOneAndDelete({
    _id: req.params.id,
    recipient: req.user._id,
  });

  if (!deleted) {
    throw ApiError.notFound('Notification not found.');
  }

  const unreadCount = await Notification.countDocuments({
    recipient: req.user._id,
    isRead: false,
  });

  return res.status(200).json({
    success: true,
    message: 'Notification deleted.',
    data: { deletedId: deleted._id, unreadCount },
  });
});

/**
 * GET /api/v1/notifications/preferences
 */
const getPreferences = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select('notificationPreferences');
  return res.status(200).json({
    success: true,
    data: user?.notificationPreferences || {
      attendance: true,
      academic: true,
      timetable: true,
      fees: true,
      notices: true,
      events: true,
      complaints: true,
    },
  });
});

/**
 * PATCH /api/v1/notifications/preferences
 */
const updatePreferences = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id);
  if (!user) throw ApiError.notFound('User not found.');
  user.notificationPreferences = {
    ...(user.notificationPreferences?.toObject
      ? user.notificationPreferences.toObject()
      : user.notificationPreferences || {}),
    ...req.body,
  };
  await user.save();

  return res.status(200).json({
    success: true,
    message: 'Notification preferences updated.',
    data: user.notificationPreferences,
  });
});

/**
 * POST /api/v1/notifications/reminders/sync
 */
const syncReminders = asyncHandler(async (req, res) => {
  const result = await runReminderCatchUpForUser(req.user);
  const unreadCount = await Notification.countDocuments({
    recipient: req.user._id,
    isRead: false,
  });
  return res.status(200).json({
    success: true,
    data: { ...result, unreadCount },
  });
});

module.exports = {
  listNotifications,
  getUnreadCount,
  markAsRead,
  markAllAsRead,
  deleteNotification,
  getPreferences,
  updatePreferences,
  syncReminders,
};
