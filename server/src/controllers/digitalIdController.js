const crypto = require('node:crypto');
const DigitalIdentity = require('../models/DigitalIdentity');
const CredentialAuditLog = require('../models/CredentialAuditLog');
const StudentProfile = require('../models/StudentProfile');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { env } = require('../config/env');
const { parsePagination, sendPaginatedResponse } = require('../utils/pagination');
const { generateStudentIdPdfBuffer } = require('../services/pdfService');
const { createAndEmitNotification } = require('../services/notificationService');

const generateVerificationId = () => crypto.randomBytes(16).toString('hex');
const generateCardNumber = () =>
  `SCID-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

const getVerifyUrl = (verificationId) => {
  const base = (env.clientOrigins && env.clientOrigins[0]) || 'https://smart-campus-portal-steel.vercel.app';
  return `${base}/verify/student-id/${verificationId}`;
};

const refreshExpiryIfNeeded = async (identity) => {
  if (identity && identity.status === 'active' && new Date(identity.expiresAt).getTime() <= Date.now()) {
    identity.status = 'expired';
    await identity.save();
  }
  return identity;
};

const buildIdentitySnapshot = (studentUser, profile, overrides = {}) => {
  const year = new Date().getFullYear();
  return {
    institutionName: overrides.institutionName || 'SMART CAMPUS UNIVERSITY (DEMO)',
    studentName: studentUser.name,
    registrationNo: profile.enrollmentNo || profile.rollNumber,
    departmentName: profile.department?.name || 'General Studies',
    departmentCode: profile.department?.code || 'GEN',
    programme: overrides.programme || 'B.Tech',
    semester: profile.semester || 1,
    section: profile.section || 'A',
    academicYear: overrides.academicYear || `${year}-${year + 1}`,
    avatarUrl: studentUser.avatarUrl || '',
    isDemo: true,
  };
};

/**
 * GET /api/v1/digital-ids/me  (Student only)
 */
const getMyDigitalId = asyncHandler(async (req, res) => {
  const latest = await DigitalIdentity.findOne({ student: req.user._id }).sort({ version: -1 });
  if (latest) await refreshExpiryIfNeeded(latest);

  return res.status(200).json({
    success: true,
    data: latest,
  });
});

/**
 * GET /api/v1/digital-ids  (Admin only)
 */
const listDigitalIds = asyncHandler(async (req, res) => {
  const { page, limit, skip, searchRegex } = parsePagination(req.query, {
    allowedSortFields: ['issuedAt', 'expiresAt', 'version', 'status'],
    defaultSort: '-issuedAt',
  });

  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  if (req.query.department) filter['snapshot.departmentCode'] = String(req.query.department).toUpperCase();
  if (req.query.semester) filter['snapshot.semester'] = Number(req.query.semester);
  if (req.query.section) filter['snapshot.section'] = String(req.query.section).toUpperCase();
  if (searchRegex) {
    filter.$or = [
      { cardNumber: searchRegex },
      { 'snapshot.studentName': searchRegex },
      { 'snapshot.registrationNo': searchRegex },
    ];
  }

  const [items, total] = await Promise.all([
    DigitalIdentity.find(filter)
      .populate('student', 'name email')
      .populate('issuedBy', 'name role')
      .sort({ issuedAt: -1 })
      .skip(skip)
      .limit(limit),
    DigitalIdentity.countDocuments(filter),
  ]);

  await Promise.all(items.map((item) => refreshExpiryIfNeeded(item)));

  return sendPaginatedResponse(res, { data: items, page, limit, total });
});

/**
 * POST /api/v1/digital-ids  (Admin only)
 */
const issueDigitalId = asyncHandler(async (req, res) => {
  const { student, programme, academicYear, institutionName, expiresAt } = req.body;

  const [studentUser, profile] = await Promise.all([
    User.findById(student),
    StudentProfile.findOne({ user: student }).populate('department', 'name code'),
  ]);
  if (!studentUser || studentUser.role !== 'student') {
    throw ApiError.badRequest('Target user must be an active student.');
  }
  if (!profile) {
    throw ApiError.badRequest('Student academic profile not found.');
  }

  const existingActive = await DigitalIdentity.findOne({ student, status: 'active' });
  if (existingActive) {
    await refreshExpiryIfNeeded(existingActive);
    if (existingActive.status === 'active') {
      throw ApiError.conflict('Student already has an active Digital ID. Use reissue instead.');
    }
  }

  const latest = await DigitalIdentity.findOne({ student }).sort({ version: -1 });
  const nextVersion = latest ? latest.version + 1 : 1;
  const resolvedExpires = expiresAt
    ? new Date(expiresAt)
    : new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);

  let identity;
  try {
    identity = await DigitalIdentity.create({
      student,
      studentProfile: profile._id,
      cardNumber: generateCardNumber(),
      verificationId: generateVerificationId(),
      version: nextVersion,
      status: 'active',
      issuedAt: new Date(),
      expiresAt: resolvedExpires,
      issuedBy: req.user._id,
      snapshot: buildIdentitySnapshot(studentUser, profile, {
        programme,
        academicYear,
        institutionName,
      }),
    });
  } catch (err) {
    if (err && err.code === 11000) {
      throw ApiError.conflict('Concurrent Digital ID issuance detected.');
    }
    throw err;
  }

  await CredentialAuditLog.create({
    entityType: 'digital_id',
    entityId: identity._id,
    action: 'id_issued',
    actor: req.user._id,
    targetStudent: student,
    details: `Issued Digital ID ${identity.cardNumber} (v${identity.version}).`,
  });

  await createAndEmitNotification({
    recipient: student,
    category: 'system',
    severity: 'present',
    priority: 'normal',
    eventKey: `did:issued:${identity._id}`,
    relatedEntity: { model: 'DigitalIdentity', id: identity._id },
    title: 'Digital Student ID Issued',
    message: `Your Digital Student ID (${identity.cardNumber}, v${identity.version}) has been issued.`,
    link: '/portal/credentials',
    essential: true,
  });

  return res.status(201).json({
    success: true,
    message: 'Digital Student ID issued successfully.',
    data: identity,
  });
});

/**
 * POST /api/v1/digital-ids/:id/reissue  (Admin only)
 */
const reissueDigitalId = asyncHandler(async (req, res) => {
  const previous = await DigitalIdentity.findById(req.params.id);
  if (!previous) throw ApiError.notFound('Digital identity not found.');

  const [studentUser, profile] = await Promise.all([
    User.findById(previous.student),
    StudentProfile.findOne({ user: previous.student }).populate('department', 'name code'),
  ]);
  if (!studentUser || !profile) {
    throw ApiError.badRequest('Student account or profile not found.');
  }

  const resolvedExpires = req.body?.expiresAt
    ? new Date(req.body.expiresAt)
    : new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);

  // Supersede existing active version(s) before issuing new active card
  const created = await DigitalIdentity.create({
    student: previous.student,
    studentProfile: profile._id,
    cardNumber: generateCardNumber(),
    verificationId: generateVerificationId(),
    version: previous.version + 1,
    status: 'expired', // temporary status to satisfy partial unique index while superseding
    issuedAt: new Date(),
    expiresAt: resolvedExpires,
    issuedBy: req.user._id,
    snapshot: buildIdentitySnapshot(studentUser, profile, {
      programme: req.body?.programme || previous.snapshot.programme,
      academicYear: req.body?.academicYear || previous.snapshot.academicYear,
      institutionName: req.body?.institutionName || previous.snapshot.institutionName,
    }),
  });

  await DigitalIdentity.updateMany(
    { student: previous.student, status: 'active', _id: { $ne: created._id } },
    { $set: { status: 'superseded', supersededBy: created._id } }
  );
  created.status = 'active';
  await created.save();

  await CredentialAuditLog.create({
    entityType: 'digital_id',
    entityId: created._id,
    action: 'id_reissued',
    actor: req.user._id,
    targetStudent: previous.student,
    details: `Reissued Digital ID ${created.cardNumber} (v${created.version}), superseding ${previous.cardNumber}.`,
  });

  await createAndEmitNotification({
    recipient: previous.student,
    category: 'system',
    severity: 'info',
    priority: 'high',
    eventKey: `did:reissued:${created._id}`,
    relatedEntity: { model: 'DigitalIdentity', id: created._id },
    title: 'Digital Student ID Reissued',
    message: `Your Digital ID has been reissued (${created.cardNumber}, v${created.version}). Previous card ${previous.cardNumber} is now superseded.`,
    link: '/portal/credentials',
    essential: true,
  });

  return res.status(201).json({
    success: true,
    message: 'Digital Student ID reissued successfully.',
    data: created,
  });
});

/**
 * PATCH /api/v1/digital-ids/:id/revoke  (Admin only)
 */
const revokeDigitalId = asyncHandler(async (req, res) => {
  const identity = await DigitalIdentity.findById(req.params.id);
  if (!identity) throw ApiError.notFound('Digital identity not found.');
  if (identity.status === 'revoked') {
    throw ApiError.badRequest('Digital identity is already revoked.');
  }

  identity.status = 'revoked';
  identity.revokedAt = new Date();
  identity.revokedBy = req.user._id;
  identity.revocationReason = req.body.reason;
  await identity.save();

  await CredentialAuditLog.create({
    entityType: 'digital_id',
    entityId: identity._id,
    action: 'id_revoked',
    actor: req.user._id,
    targetStudent: identity.student,
    details: `Revoked Digital ID ${identity.cardNumber}: ${req.body.reason}`,
  });

  await createAndEmitNotification({
    recipient: identity.student,
    category: 'system',
    severity: 'warning',
    priority: 'urgent',
    eventKey: `did:revoked:${identity._id}`,
    relatedEntity: { model: 'DigitalIdentity', id: identity._id },
    title: 'Digital Student ID Revoked',
    message: `Your Digital Student ID (${identity.cardNumber}) was revoked. Reason: ${req.body.reason}`,
    link: '/portal/credentials',
    essential: true,
  });

  return res.status(200).json({
    success: true,
    message: 'Digital Student ID revoked.',
    data: identity,
  });
});

/**
 * GET /api/v1/digital-ids/:id/pdf  (Student owner or Admin)
 */
const downloadDigitalIdPdf = asyncHandler(async (req, res) => {
  const identity = await DigitalIdentity.findById(req.params.id);
  if (!identity) throw ApiError.notFound('Digital identity not found.');

  if (req.user.role !== 'admin' && String(identity.student) !== String(req.user._id)) {
    throw ApiError.forbidden('You can only download your own Digital Student ID.');
  }

  await refreshExpiryIfNeeded(identity);
  const buffer = await generateStudentIdPdfBuffer(identity, getVerifyUrl(identity.verificationId));

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${identity.cardNumber}.pdf"`);
  res.setHeader('Cache-Control', 'no-store');
  return res.status(200).send(buffer);
});

/**
 * GET /api/v1/digital-ids/:id/history  (Admin only)
 */
const getDigitalIdHistory = asyncHandler(async (req, res) => {
  const logs = await CredentialAuditLog.find({
    entityType: 'digital_id',
    entityId: req.params.id,
  })
    .populate('actor', 'name role')
    .sort({ createdAt: -1 });

  return res.status(200).json({ success: true, data: logs });
});

module.exports = {
  getMyDigitalId,
  listDigitalIds,
  issueDigitalId,
  reissueDigitalId,
  revokeDigitalId,
  downloadDigitalIdPdf,
  getDigitalIdHistory,
};
