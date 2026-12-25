const crypto = require('crypto');
const mongoose = require('mongoose');
const FeeRecord = require('../models/FeeRecord');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { parsePagination, sendPaginatedResponse } = require('../utils/pagination');
const { createAndEmitNotification } = require('../services/notificationService');

const FEE_POPULATE = [
  { path: 'student', select: 'name email avatarUrl' },
  { path: 'createdBy', select: 'name email role' },
  { path: 'transactions.recordedBy', select: 'name email role' },
];

const generateReferenceId = () =>
  `PAY-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

/**
 * GET /api/v1/fees  (Admin: all | Student: own only | Faculty: 403)
 */
const listFees = asyncHandler(async (req, res) => {
  const { page, limit, skip, sort, searchRegex } = parsePagination(req.query, {
    allowedSortFields: ['dueDate', 'totalAmount', 'paidAmount', 'remainingBalance', 'status', 'semester', 'createdAt'],
    defaultSort: '-createdAt',
  });

  const filter = {};
  if (req.user.role === 'student') {
    if (req.query.student && String(req.query.student) !== String(req.user._id)) {
      throw ApiError.forbidden('Students can only view their own fee records.');
    }
    filter.student = req.user._id;
  } else if (req.query.student) {
    filter.student = req.query.student;
  }

  if (req.query.category) filter.category = req.query.category;
  if (req.query.status) filter.status = req.query.status;
  if (req.query.semester) filter.semester = req.query.semester;
  if (searchRegex) {
    const matchingUsers =
      req.user.role === 'admin'
        ? await User.find({
            role: 'student',
            $or: [{ name: searchRegex }, { email: searchRegex }],
          }).distinct('_id')
        : [];
    filter.$or = [
      { title: searchRegex },
      { remarks: searchRegex },
      ...(matchingUsers.length > 0 ? [{ student: { $in: matchingUsers } }] : []),
    ];
  }

  const [records, total] = await Promise.all([
    FeeRecord.find(filter).populate(FEE_POPULATE).sort(sort).skip(skip).limit(limit),
    FeeRecord.countDocuments(filter),
  ]);

  return sendPaginatedResponse(res, { data: records, page, limit, total });
});

/**
 * GET /api/v1/fees/summary  (Admin: campus summary | Student: own summary)
 */
const getFeeSummary = asyncHandler(async (req, res) => {
  const match = {};
  if (req.user.role === 'student') {
    if (req.query.student && String(req.query.student) !== String(req.user._id)) {
      throw ApiError.forbidden('Students can only view their own fee summary.');
    }
    match.student = req.user._id;
  } else if (req.query.student) {
    match.student = new mongoose.Types.ObjectId(req.query.student);
  }

  const [agg] = await FeeRecord.aggregate([
    { $match: match },
    {
      $group: {
        _id: null,
        totalRecords: { $sum: 1 },
        totalBilled: { $sum: '$totalAmount' },
        totalCollected: { $sum: '$paidAmount' },
        totalPending: { $sum: '$remainingBalance' },
        paidCount: { $sum: { $cond: [{ $eq: ['$status', 'paid'] }, 1, 0] } },
        partialCount: { $sum: { $cond: [{ $eq: ['$status', 'partial'] }, 1, 0] } },
        pendingCount: { $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] } },
        overdueCount: { $sum: { $cond: [{ $eq: ['$status', 'overdue'] }, 1, 0] } },
      },
    },
  ]);

  const summary = agg || {
    totalRecords: 0,
    totalBilled: 0,
    totalCollected: 0,
    totalPending: 0,
    paidCount: 0,
    partialCount: 0,
    pendingCount: 0,
    overdueCount: 0,
  };

  return res.status(200).json({
    success: true,
    data: {
      totalRecords: summary.totalRecords,
      totalBilled: FeeRecord.round2(summary.totalBilled),
      totalCollected: FeeRecord.round2(summary.totalCollected),
      totalPending: FeeRecord.round2(summary.totalPending),
      paidCount: summary.paidCount,
      partialCount: summary.partialCount,
      pendingCount: summary.pendingCount,
      overdueCount: summary.overdueCount,
    },
  });
});

/**
 * GET /api/v1/fees/:id
 */
const getFeeById = asyncHandler(async (req, res) => {
  const fee = await FeeRecord.findById(req.params.id).populate(FEE_POPULATE);
  if (!fee) {
    throw ApiError.notFound('Fee record not found.');
  }

  if (req.user.role === 'student' && String(fee.student._id || fee.student) !== String(req.user._id)) {
    throw ApiError.forbidden('Students can only view their own fee records.');
  }

  return res.status(200).json({
    success: true,
    data: fee,
  });
});

/**
 * POST /api/v1/fees  (Admin only)
 */
const createFee = asyncHandler(async (req, res) => {
  const {
    student,
    title,
    category,
    semester,
    totalAmount,
    paidAmount = 0,
    dueDate,
    remarks,
    paymentMethod,
    referenceId,
  } = req.body;

  const studentUser = await User.findById(student);
  if (!studentUser || studentUser.role !== 'student') {
    throw ApiError.badRequest('Student account not found.');
  }

  const normalizedPaid = FeeRecord.round2(paidAmount);
  const normalizedTotal = FeeRecord.round2(totalAmount);
  if (normalizedPaid > normalizedTotal) {
    throw ApiError.badRequest('Initial paid amount cannot exceed total amount.');
  }

  const transactions =
    normalizedPaid > 0
      ? [
          {
            amount: normalizedPaid,
            method: paymentMethod || 'online',
            referenceId: (referenceId || generateReferenceId()).toUpperCase(),
            note: 'Initial payment recorded with fee entry',
            paidAt: new Date(),
            recordedBy: req.user._id,
          },
        ]
      : [];

  const fee = await FeeRecord.create({
    student,
    title,
    category: category || 'tuition',
    semester,
    totalAmount: normalizedTotal,
    paidAmount: normalizedPaid,
    dueDate: new Date(dueDate),
    remarks: remarks || '',
    transactions,
    createdBy: req.user._id,
  });

  const populated = await fee.populate(FEE_POPULATE);

  try {
    await createAndEmitNotification({
      recipient: student,
      category: 'fee',
      severity: 'info',
      priority: 'normal',
      eventKey: `fee:new:${fee._id}`,
      relatedEntity: { model: 'FeeRecord', id: fee._id },
      title: `New Fee Assigned: ${fee.title}`,
      message: `A fee of ₹${fee.totalAmount.toLocaleString()} for ${fee.title} (Remaining: ₹${fee.remainingBalance.toLocaleString()}) has been assigned.`,
      link: '/portal/fees',
    });
  } catch {
    // Non-fatal
  }

  return res.status(201).json({
    success: true,
    message: 'Fee record created successfully.',
    data: populated,
  });
});

/**
 * PATCH /api/v1/fees/:id  (Admin only)
 */
const updateFee = asyncHandler(async (req, res) => {
  const fee = await FeeRecord.findById(req.params.id);
  if (!fee) {
    throw ApiError.notFound('Fee record not found.');
  }

  if (req.body.totalAmount !== undefined) {
    const nextTotal = FeeRecord.round2(req.body.totalAmount);
    if (nextTotal < fee.paidAmount) {
      throw ApiError.badRequest(
        `Total amount (${nextTotal}) cannot be less than amount already paid (${fee.paidAmount}).`
      );
    }
    fee.totalAmount = nextTotal;
  }

  if (req.body.title !== undefined) fee.title = req.body.title;
  if (req.body.category !== undefined) fee.category = req.body.category;
  if (req.body.semester !== undefined) fee.semester = req.body.semester;
  if (req.body.dueDate !== undefined) fee.dueDate = new Date(req.body.dueDate);
  if (req.body.remarks !== undefined) fee.remarks = req.body.remarks;

  await fee.save();
  const populated = await fee.populate(FEE_POPULATE);

  return res.status(200).json({
    success: true,
    message: 'Fee record updated successfully.',
    data: populated,
  });
});

/**
 * POST /api/v1/fees/:id/payments  (Admin only)
 */
const recordPayment = asyncHandler(async (req, res) => {
  const fee = await FeeRecord.findById(req.params.id);
  if (!fee) {
    throw ApiError.notFound('Fee record not found.');
  }

  const amount = FeeRecord.round2(req.body.amount);
  const currentBalance = FeeRecord.round2(Math.max(0, fee.totalAmount - fee.paidAmount));

  if (currentBalance <= 0 || fee.status === 'paid') {
    throw ApiError.badRequest('This fee record is already fully paid.');
  }
  if (amount <= 0) {
    throw ApiError.badRequest('Payment amount must be greater than zero.');
  }
  if (amount > currentBalance) {
    throw ApiError.badRequest(
      `Overpayment prevented: payment (${amount}) exceeds remaining balance (${currentBalance}).`
    );
  }

  fee.transactions.push({
    amount,
    method: req.body.method || 'online',
    referenceId: (req.body.referenceId || generateReferenceId()).toUpperCase(),
    note: req.body.note || '',
    paidAt: req.body.paidAt ? new Date(req.body.paidAt) : new Date(),
    recordedBy: req.user._id,
  });
  fee.paidAmount = FeeRecord.round2(fee.paidAmount + amount);

  await fee.save();
  const populated = await fee.populate(FEE_POPULATE);

  try {
    const latestTx = fee.transactions[fee.transactions.length - 1];
    await createAndEmitNotification({
      recipient: fee.student,
      category: 'fee',
      severity: 'present',
      priority: 'normal',
      eventKey: `fee:pay:${fee._id}:${latestTx?.referenceId || Date.now()}`,
      relatedEntity: { model: 'FeeRecord', id: fee._id },
      title: 'Payment Recorded & Receipt Available',
      message: `Payment of ₹${amount.toLocaleString()} recorded for ${fee.title} (Ref: ${latestTx?.referenceId || 'N/A'}). Remaining balance: ₹${fee.remainingBalance.toLocaleString()}.`,
      link: '/portal/fees',
      essential: true,
    });
  } catch {
    // Non-fatal
  }

  return res.status(201).json({
    success: true,
    message: 'Payment recorded successfully.',
    data: populated,
  });
});

/**
 * DELETE /api/v1/fees/:id  (Admin only)
 */
const deleteFee = asyncHandler(async (req, res) => {
  const fee = await FeeRecord.findById(req.params.id);
  if (!fee) {
    throw ApiError.notFound('Fee record not found.');
  }
  await fee.deleteOne();

  return res.status(200).json({
    success: true,
    message: 'Fee record deleted successfully.',
  });
});

module.exports = {
  listFees,
  getFeeSummary,
  getFeeById,
  createFee,
  updateFee,
  recordPayment,
  deleteFee,
};
