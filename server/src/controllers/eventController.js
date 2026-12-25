const Event = require('../models/Event');
const User = require('../models/User');
const Notification = require('../models/Notification');
const NotificationOutbox = require('../models/NotificationOutbox');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { parsePagination, sendPaginatedResponse } = require('../utils/pagination');
const {
  createAndEmitNotification,
  dispatchToRecipients,
  formatDateInTimezone,
} = require('../services/notificationService');

const resolveEventBroadcastUsers = async () => {
  const query = { isActive: true };
  if (process.env.TEST_ISOLATE_BROADCASTS === '1') {
    query.email = /^(?:p3_|p14\.|p15\.|p16\.|p17\.|p17b\.|qa\.)/i;
  }
  return User.find(query).distinct('_id');
};

const withdrawEventNotifications = async (eventId) => {
  await Promise.all([
    Notification.deleteMany({ 'relatedEntity.model': 'Event', 'relatedEntity.id': eventId }),
    NotificationOutbox.deleteMany({ 'payload.relatedEntity.model': 'Event', 'payload.relatedEntity.id': eventId }),
  ]);
};

const EVENT_POPULATE = [
  { path: 'createdBy', select: 'name email role' },
  { path: 'registeredUsers', select: 'name email role' },
];

const formatEventForUser = (event, user) => {
  const json = event.toJSON();
  const attendeeCount = Array.isArray(json.registeredUsers) ? json.registeredUsers.length : 0;
  const isRegistered = Array.isArray(json.registeredUsers)
    ? json.registeredUsers.some((u) => String(u._id || u) === String(user._id))
    : false;

  if (user.role !== 'admin') {
    delete json.registeredUsers;
  }

  return {
    ...json,
    attendeeCount,
    isRegistered,
  };
};

/**
 * GET /api/v1/events
 */
const listEvents = asyncHandler(async (req, res) => {
  const { page, limit, skip, sort, searchRegex } = parsePagination(req.query, {
    allowedSortFields: ['date', 'title', 'category', 'status', 'capacity', 'createdAt'],
    defaultSort: 'date',
  });

  const filter = {};
  if (req.user.role !== 'admin') {
    filter.status = { $in: ['published', 'completed'] };
  } else if (req.query.status) {
    filter.status = req.query.status;
  }

  if (req.query.category) filter.category = req.query.category;

  if (req.query.upcoming) {
    filter.date = { $gte: new Date() };
    if (req.user.role !== 'admin') {
      filter.status = 'published';
    }
  } else if (req.query.startDate || req.query.endDate) {
    filter.date = {};
    if (req.query.startDate) filter.date.$gte = new Date(req.query.startDate);
    if (req.query.endDate) filter.date.$lte = new Date(req.query.endDate);
  }

  if (searchRegex) {
    filter.$or = [
      { title: searchRegex },
      { description: searchRegex },
      { location: searchRegex },
      { organizer: searchRegex },
    ];
  }

  const [events, total] = await Promise.all([
    Event.find(filter).populate(EVENT_POPULATE).sort(sort).skip(skip).limit(limit),
    Event.countDocuments(filter),
  ]);

  return sendPaginatedResponse(res, {
    data: events.map((e) => formatEventForUser(e, req.user)),
    page,
    limit,
    total,
  });
});

/**
 * GET /api/v1/events/:id
 */
const getEventById = asyncHandler(async (req, res) => {
  const event = await Event.findById(req.params.id).populate(EVENT_POPULATE);
  if (!event) {
    throw ApiError.notFound('Event not found.');
  }

  if (req.user.role !== 'admin' && !['published', 'completed'].includes(event.status)) {
    throw ApiError.forbidden('This event is not currently published.');
  }

  return res.status(200).json({
    success: true,
    data: formatEventForUser(event, req.user),
  });
});

/**
 * POST /api/v1/events  (Admin only)
 */
const createEvent = asyncHandler(async (req, res) => {
  const {
    title,
    description,
    category,
    location,
    date,
    startTime,
    endTime,
    organizer,
    capacity,
    status = 'draft',
  } = req.body;

  const event = await Event.create({
    title,
    description,
    category: category || 'academic',
    location,
    date: new Date(date),
    startTime,
    endTime: endTime || '',
    organizer,
    capacity: capacity || 200,
    status,
    publishedAt: status === 'published' ? new Date() : null,
    createdBy: req.user._id,
  });

  const populated = await event.populate(EVENT_POPULATE);

  if (status === 'published') {
    try {
      const userIds = await resolveEventBroadcastUsers();
      await dispatchToRecipients({
        recipients: userIds,
        category: 'event',
        severity: 'info',
        priority: 'normal',
        eventKeyPrefix: `event:pub:${event._id}`,
        relatedEntity: { model: 'Event', id: event._id },
        title: `New Campus Event: ${event.title}`,
        message: `${event.title} on ${formatDateInTimezone(event.date)} at ${event.location}.`,
        link: '/portal/events',
      });
    } catch {
      // Non-fatal
    }
  }

  return res.status(201).json({
    success: true,
    message: status === 'published' ? 'Event created and published.' : 'Event saved as draft.',
    data: formatEventForUser(populated, req.user),
  });
});

/**
 * PATCH /api/v1/events/:id  (Admin only)
 */
const updateEvent = asyncHandler(async (req, res) => {
  const event = await Event.findById(req.params.id);
  if (!event) {
    throw ApiError.notFound('Event not found.');
  }

  const updates = { ...req.body };
  if (updates.date) updates.date = new Date(updates.date);
  if (updates.capacity !== undefined && updates.capacity < event.registeredUsers.length) {
    throw ApiError.badRequest(
      `Capacity cannot be less than current registered attendees (${event.registeredUsers.length}).`
    );
  }

  const prevStatus = event.status;
  const prevDate = event.date?.getTime();
  const prevLocation = event.location;

  Object.assign(event, updates);
  if (event.status === 'published' && !event.publishedAt) {
    event.publishedAt = new Date();
  }
  await event.save();

  const populated = await event.populate(EVENT_POPULATE);

  try {
    const justPublished = prevStatus !== 'published' && event.status === 'published';
    const unpublishedToDraft = prevStatus === 'published' && event.status === 'draft';
    const isCancelled = updates.status === 'cancelled' && prevStatus !== 'cancelled';
    const rescheduled =
      event.status === 'published' &&
      prevStatus === 'published' &&
      ((updates.date && event.date?.getTime() !== prevDate) ||
        (updates.location && event.location !== prevLocation));

    if (unpublishedToDraft) {
      await withdrawEventNotifications(event._id);
    } else if (justPublished) {
      const userIds = await resolveEventBroadcastUsers();
      await dispatchToRecipients({
        recipients: userIds,
        category: 'event',
        severity: 'info',
        priority: 'normal',
        eventKeyPrefix: `event:pub:${event._id}`,
        relatedEntity: { model: 'Event', id: event._id },
        title: `New Campus Event: ${event.title}`,
        message: `${event.title} on ${formatDateInTimezone(event.date)} at ${event.location}.`,
        link: '/portal/events',
      });
    } else if ((isCancelled || rescheduled) && event.registeredUsers?.length > 0) {
      await dispatchToRecipients({
        recipients: event.registeredUsers,
        category: 'event',
        severity: isCancelled ? 'warning' : 'info',
        priority: 'high',
        eventKeyPrefix: `event:upd:${event._id}:${event.updatedAt.getTime()}`,
        relatedEntity: { model: 'Event', id: event._id },
        title: isCancelled ? `Event Cancelled: ${event.title}` : `Event Rescheduled: ${event.title}`,
        message: isCancelled
          ? `${event.title} has been cancelled.`
          : `${event.title} updated to ${formatDateInTimezone(event.date)} at ${event.location}.`,
        link: '/portal/events',
      });
    }
  } catch {
    // Non-fatal
  }

  return res.status(200).json({
    success: true,
    message: 'Event updated successfully.',
    data: formatEventForUser(populated, req.user),
  });
});

/**
 * PATCH /api/v1/events/:id/publish  (Admin only)
 */
const publishEvent = asyncHandler(async (req, res) => {
  const event = await Event.findById(req.params.id);
  if (!event) {
    throw ApiError.notFound('Event not found.');
  }

  const prevStatus = event.status;
  event.status = 'published';
  event.publishedAt = event.publishedAt || new Date();
  await event.save();

  const populated = await event.populate(EVENT_POPULATE);

  if (prevStatus !== 'published') {
    try {
      const userIds = await resolveEventBroadcastUsers();
      await dispatchToRecipients({
        recipients: userIds,
        category: 'event',
        severity: 'info',
        priority: 'normal',
        eventKeyPrefix: `event:pub:${event._id}`,
        relatedEntity: { model: 'Event', id: event._id },
        title: `New Campus Event: ${event.title}`,
        message: `${event.title} on ${formatDateInTimezone(event.date)} at ${event.location}.`,
        link: '/portal/events',
      });
    } catch {
      // Non-fatal
    }
  }

  return res.status(200).json({
    success: true,
    message: 'Event published successfully.',
    data: formatEventForUser(populated, req.user),
  });
});

/**
 * POST /api/v1/events/:id/rsvp  (All authenticated)
 */
const rsvpEvent = asyncHandler(async (req, res) => {
  const existing = await Event.findById(req.params.id);
  if (!existing) {
    throw ApiError.notFound('Event not found.');
  }
  if (existing.status !== 'published') {
    throw ApiError.badRequest('RSVP is only available for published events.');
  }
  if (existing.registeredUsers.some((id) => String(id) === String(req.user._id))) {
    throw ApiError.conflict('You are already registered for this event.');
  }

  // Atomic capacity & duplicate guard to prevent race conditions under concurrent RSVPs
  const updated = await Event.findOneAndUpdate(
    {
      _id: req.params.id,
      status: 'published',
      registeredUsers: { $ne: req.user._id },
      $expr: { $lt: [{ $size: '$registeredUsers' }, '$capacity'] },
    },
    { $addToSet: { registeredUsers: req.user._id } },
    { new: true }
  ).populate(EVENT_POPULATE);

  if (!updated) {
    throw ApiError.conflict('Event has reached maximum capacity or you are already registered.');
  }

  try {
    await createAndEmitNotification({
      recipient: req.user._id,
      category: 'event',
      severity: 'present',
      priority: 'normal',
      eventKey: `event:rsvp:${updated._id}:${req.user._id}:${Date.now()}`,
      relatedEntity: { model: 'Event', id: updated._id },
      title: `Event Registration Confirmed: ${updated.title}`,
      message: `You are registered for ${updated.title} on ${formatDateInTimezone(
        updated.date
      )} at ${updated.location}.`,
      link: '/portal/events',
      essential: true,
    });
  } catch {
    // Non-fatal
  }

  return res.status(200).json({
    success: true,
    message: 'Registered for event successfully.',
    data: formatEventForUser(updated, req.user),
  });
});

/**
 * DELETE /api/v1/events/:id/rsvp  (All authenticated)
 */
const cancelRsvp = asyncHandler(async (req, res) => {
  const event = await Event.findById(req.params.id);
  if (!event) {
    throw ApiError.notFound('Event not found.');
  }

  event.registeredUsers = event.registeredUsers.filter(
    (id) => String(id) !== String(req.user._id)
  );
  await event.save();

  const populated = await event.populate(EVENT_POPULATE);

  return res.status(200).json({
    success: true,
    message: 'Event registration cancelled.',
    data: formatEventForUser(populated, req.user),
  });
});

/**
 * DELETE /api/v1/events/:id  (Admin only)
 */
const deleteEvent = asyncHandler(async (req, res) => {
  const event = await Event.findById(req.params.id);
  if (!event) {
    throw ApiError.notFound('Event not found.');
  }
  await event.deleteOne();

  return res.status(200).json({
    success: true,
    message: 'Event deleted successfully.',
  });
});

module.exports = {
  listEvents,
  getEventById,
  createEvent,
  updateEvent,
  publishEvent,
  rsvpEvent,
  cancelRsvp,
  deleteEvent,
};
