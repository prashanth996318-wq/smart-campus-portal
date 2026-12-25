const Complaint = require('../models/Complaint');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { parsePagination, sendPaginatedResponse } = require('../utils/pagination');
const {
  createAndEmitNotification,
  dispatchToRecipients,
} = require('../services/notificationService');

const COMPLAINT_POPULATE = [
  { path: 'submittedBy', select: 'name email role avatarUrl' },
  { path: 'assignedTo', select: 'name email role' },
  { path: 'timeline.updatedBy', select: 'name email role' },
];

/**
 * GET /api/v1/complaints  (Admin: all | Student/Faculty: own only)
 */
const listComplaints = asyncHandler(async (req, res) => {
  const { page, limit, skip, sort, searchRegex } = parsePagination(req.query, {
    allowedSortFields: ['createdAt', 'updatedAt', 'priority', 'status', 'category', 'ticketNo'],
    defaultSort: '-createdAt',
  });

  const filter = {};
  if (req.user.role !== 'admin') {
    filter.submittedBy = req.user._id;
  }

  if (req.query.category) filter.category = req.query.category;
  if (req.query.priority) filter.priority = req.query.priority;
  if (req.query.status) filter.status = req.query.status;

  if (searchRegex) {
    filter.$or = [
      { ticketNo: searchRegex },
      { subject: searchRegex },
      { description: searchRegex },
    ];
  }

  const [complaints, total] = await Promise.all([
    Complaint.find(filter).populate(COMPLAINT_POPULATE).sort(sort).skip(skip).limit(limit),
    Complaint.countDocuments(filter),
  ]);

  return sendPaginatedResponse(res, { data: complaints, page, limit, total });
});

/**
 * GET /api/v1/complaints/:id
 */
const getComplaintById = asyncHandler(async (req, res) => {
  const complaint = await Complaint.findById(req.params.id).populate(COMPLAINT_POPULATE);
  if (!complaint) {
    throw ApiError.notFound('Complaint not found.');
  }

  if (
    req.user.role !== 'admin' &&
    String(complaint.submittedBy._id || complaint.submittedBy) !== String(req.user._id)
  ) {
    throw ApiError.forbidden('You can only view your own complaints.');
  }

  return res.status(200).json({
    success: true,
    data: complaint,
  });
});

/**
 * POST /api/v1/complaints  (Student & Faculty)
 * Status is always forced to 'Pending'. Admin fields are rejected by strict Zod schema.
 */
const createComplaint = asyncHandler(async (req, res) => {
  const { category, priority, subject, description } = req.body;

  const complaint = await Complaint.create({
    submittedBy: req.user._id,
    role: req.user.role,
    category,
    priority: priority || 'medium',
    subject,
    description,
    status: 'Pending',
    timeline: [
      {
        status: 'Pending',
        note: 'Complaint submitted.',
        updatedBy: req.user._id,
        updatedAt: new Date(),
      },
    ],
  });

  const populated = await complaint.populate(COMPLAINT_POPULATE);

  try {
    const adminIds = await User.find({ role: 'admin', isActive: true }).distinct('_id');
    await dispatchToRecipients({
      recipients: adminIds,
      category: 'complaint',
      severity: 'warning',
      priority: complaint.priority === 'urgent' || complaint.priority === 'high' ? 'high' : 'normal',
      eventKeyPrefix: `cmp:new:${complaint._id}`,
      relatedEntity: { model: 'Complaint', id: complaint._id },
      title: `New Complaint Submitted: ${complaint.ticketNo}`,
      message: `${req.user.name} (${req.user.role}) submitted [${complaint.category}]: "${complaint.subject}".`,
      link: '/portal/complaints',
    });
  } catch {
    // Non-fatal
  }

  return res.status(201).json({
    success: true,
    message: 'Complaint submitted successfully.',
    data: populated,
  });
});

/**
 * PATCH /api/v1/complaints/:id/status  (Admin only)
 */
const updateComplaintStatus = asyncHandler(async (req, res) => {
  const complaint = await Complaint.findById(req.params.id);
  if (!complaint) {
    throw ApiError.notFound('Complaint not found.');
  }

  const { status, resolutionNote, assignedTo, priority } = req.body;

  if (assignedTo) {
    const assignee = await User.findById(assignedTo);
    if (!assignee || !['admin', 'faculty'].includes(assignee.role)) {
      throw ApiError.badRequest('Assignee must be an existing admin or faculty user.');
    }
    complaint.assignedTo = assignedTo;
  } else if (assignedTo === null) {
    complaint.assignedTo = null;
  }

  complaint.status = status;
  if (priority !== undefined) complaint.priority = priority;
  if (resolutionNote !== undefined) complaint.resolutionNote = resolutionNote;

  if (['Resolved', 'Rejected'].includes(status)) {
    complaint.resolvedAt = new Date();
  } else {
    complaint.resolvedAt = null;
  }

  complaint.timeline.push({
    status,
    note: resolutionNote || `Status updated to ${status}.`,
    updatedBy: req.user._id,
    updatedAt: new Date(),
  });

  await complaint.save();
  const populated = await complaint.populate(COMPLAINT_POPULATE);

  try {
    await createAndEmitNotification({
      recipient: complaint.submittedBy,
      category: 'complaint',
      severity: status === 'Resolved' ? 'present' : status === 'Rejected' ? 'absent' : 'info',
      priority: status === 'Resolved' ? 'high' : 'normal',
      eventKey: `cmp:upd:${complaint._id}:${complaint.updatedAt.getTime()}`,
      relatedEntity: { model: 'Complaint', id: complaint._id },
      title: `Complaint ${status}: ${complaint.ticketNo}`,
      message: `Your complaint "${complaint.subject}" (${complaint.ticketNo}) is now ${status}.${
        resolutionNote ? ` Note: ${resolutionNote}` : ''
      }`,
      link: '/portal/complaints',
    });
  } catch {
    // Non-fatal
  }

  return res.status(200).json({
    success: true,
    message: `Complaint status updated to '${status}'.`,
    data: populated,
  });
});

/**
 * DELETE /api/v1/complaints/:id
 * Admin: any | Submitter: own complaint only while status === 'Pending'
 */
const deleteComplaint = asyncHandler(async (req, res) => {
  const complaint = await Complaint.findById(req.params.id);
  if (!complaint) {
    throw ApiError.notFound('Complaint not found.');
  }

  if (req.user.role !== 'admin') {
    if (String(complaint.submittedBy) !== String(req.user._id)) {
      throw ApiError.forbidden('You can only delete your own complaints.');
    }
    if (complaint.status !== 'Pending') {
      throw ApiError.badRequest('Only pending complaints can be withdrawn.');
    }
  }

  await complaint.deleteOne();

  return res.status(200).json({
    success: true,
    message: 'Complaint deleted successfully.',
  });
});

module.exports = {
  listComplaints,
  getComplaintById,
  createComplaint,
  updateComplaintStatus,
  deleteComplaint,
};
