const crypto = require('node:crypto');
const CertificateTemplate = require('../models/CertificateTemplate');
const CertificateRequest = require('../models/CertificateRequest');
const IssuedCertificate = require('../models/IssuedCertificate');
const CredentialAuditLog = require('../models/CredentialAuditLog');
const StudentProfile = require('../models/StudentProfile');
const Course = require('../models/Course');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { env } = require('../config/env');
const { parsePagination, sendPaginatedResponse } = require('../utils/pagination');
const { generateCertificatePdfBuffer } = require('../services/pdfService');
const { createAndEmitNotification, dispatchToRecipients } = require('../services/notificationService');

const generateVerificationId = () => crypto.randomBytes(16).toString('hex');
const generateCertNumber = () =>
  `SC-CERT-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

const getVerifyUrl = (verificationId) => {
  const base = (env.clientOrigins && env.clientOrigins[0]) || 'https://smart-campus-portal-steel.vercel.app';
  return `${base}/verify/certificate/${verificationId}`;
};

const getActiveAdminIds = async () => {
  const query = { role: 'admin', isActive: true };
  if (process.env.TEST_ISOLATE_BROADCASTS === '1') {
    query.email = /^(?:p3_|p14\.|p15\.|p16\.|p17\.|p17b\.|p18\.|qa\.)/i;
  }
  return User.find(query).distinct('_id');
};

/**
 * GET /api/v1/certificates/templates
 */
const listTemplates = asyncHandler(async (_req, res) => {
  const templates = await CertificateTemplate.find({ isActive: true }).sort({ category: 1, name: 1 });
  return res.status(200).json({ success: true, data: templates });
});

/**
 * POST /api/v1/certificates/templates  (Admin only)
 */
const createTemplate = asyncHandler(async (req, res) => {
  const created = await CertificateTemplate.create(req.body);
  return res.status(201).json({
    success: true,
    message: 'Certificate template created.',
    data: created,
  });
});

/**
 * GET /api/v1/certificates/requests
 */
const listRequests = asyncHandler(async (req, res) => {
  const { page, limit, skip, searchRegex } = parsePagination(req.query, {
    allowedSortFields: ['createdAt', 'status', 'category'],
    defaultSort: '-createdAt',
  });

  const filter = {};
  if (req.user.role === 'student') {
    filter.student = req.user._id;
  } else if (req.user.role === 'faculty') {
    filter.recommendedBy = req.user._id;
  }

  if (req.query.status) filter.status = req.query.status;
  if (req.query.category) filter.category = req.query.category;
  if (searchRegex) {
    filter.$or = [{ title: searchRegex }, { purpose: searchRegex }];
  }

  const [items, total] = await Promise.all([
    CertificateRequest.find(filter)
      .populate('student', 'name email')
      .populate('recommendedBy', 'name email')
      .populate('reviewedBy', 'name role')
      .populate('issuedCertificate')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    CertificateRequest.countDocuments(filter),
  ]);

  return sendPaginatedResponse(res, { data: items, page, limit, total });
});

/**
 * POST /api/v1/certificates/requests  (Student only)
 */
const submitRequest = asyncHandler(async (req, res) => {
  const { category, title, purpose, achievementDetails, template } = req.body;
  const profile = await StudentProfile.findOne({ user: req.user._id });

  const duplicate = await CertificateRequest.findOne({
    student: req.user._id,
    category,
    title,
    status: { $in: ['pending', 'under_review', 'approved'] },
  });
  if (duplicate) {
    throw ApiError.conflict('An active certificate request with this category and title already exists.');
  }

  let reqDoc;
  try {
    reqDoc = await CertificateRequest.create({
      student: req.user._id,
      studentProfile: profile?._id || null,
      category,
      title,
      purpose,
      achievementDetails: achievementDetails || '',
      template: template || null,
      status: 'pending',
    });
  } catch (err) {
    if (err && err.code === 11000) {
      throw ApiError.conflict('Duplicate active certificate request.');
    }
    throw err;
  }

  await CredentialAuditLog.create({
    entityType: 'certificate_request',
    entityId: reqDoc._id,
    action: 'request_submitted',
    actor: req.user._id,
    targetStudent: req.user._id,
    details: `Student requested ${category} certificate: ${title}`,
  });

  const adminIds = await getActiveAdminIds();
  await dispatchToRecipients({
    recipients: adminIds,
    category: 'academic_alert',
    severity: 'info',
    priority: 'normal',
    eventKeyPrefix: `cert:req:${reqDoc._id}`,
    relatedEntity: { model: 'CertificateRequest', id: reqDoc._id },
    title: `Certificate Request: ${title}`,
    message: `${req.user.name} requested a ${category.replace('_', ' ')} certificate (${title}).`,
    link: '/portal/credentials',
  }).catch(() => {});

  return res.status(201).json({
    success: true,
    message: 'Certificate request submitted.',
    data: reqDoc,
  });
});

/**
 * PATCH /api/v1/certificates/requests/:id/cancel  (Student owner only)
 */
const cancelRequest = asyncHandler(async (req, res) => {
  const reqDoc = await CertificateRequest.findById(req.params.id);
  if (!reqDoc) throw ApiError.notFound('Certificate request not found.');
  if (String(reqDoc.student) !== String(req.user._id)) {
    throw ApiError.forbidden('You can only cancel your own certificate requests.');
  }
  if (!['pending', 'under_review'].includes(reqDoc.status)) {
    throw ApiError.badRequest('Only pending or under-review requests can be cancelled.');
  }

  reqDoc.status = 'cancelled';
  await reqDoc.save();

  await CredentialAuditLog.create({
    entityType: 'certificate_request',
    entityId: reqDoc._id,
    action: 'request_cancelled',
    actor: req.user._id,
    targetStudent: req.user._id,
    details: 'Student cancelled pending certificate request.',
  });

  return res.status(200).json({
    success: true,
    message: 'Certificate request cancelled.',
    data: reqDoc,
  });
});

/**
 * POST /api/v1/certificates/recommendations  (Faculty only — scoped to assigned courses)
 */
const recommendCertificate = asyncHandler(async (req, res) => {
  const { student, category, title, purpose, achievementDetails } = req.body;

  const [studentUser, profile, assignedCourses] = await Promise.all([
    User.findById(student),
    StudentProfile.findOne({ user: student }),
    Course.find({ faculty: req.user._id }).select('_id department semester').lean(),
  ]);

  if (!studentUser || studentUser.role !== 'student' || !profile) {
    throw ApiError.badRequest('Target student not found.');
  }

  const assignedIds = new Set(assignedCourses.map((c) => String(c._id)));
  const inCourses = Array.isArray(profile.courses) && profile.courses.some((cid) => assignedIds.has(String(cid)));
  const inClass = assignedCourses.some(
    (c) =>
      String(c.department) === String(profile.department) &&
      Number(c.semester) === Number(profile.semester)
  );
  if (!inCourses && !inClass) {
    throw ApiError.forbidden('You can only recommend students within your assigned courses.');
  }

  const duplicate = await CertificateRequest.findOne({
    student,
    category,
    title,
    status: { $in: ['pending', 'under_review', 'approved'] },
  });
  if (duplicate) {
    throw ApiError.conflict('An active recommendation/request already exists for this certificate.');
  }

  const reqDoc = await CertificateRequest.create({
    student,
    studentProfile: profile._id,
    recommendedBy: req.user._id,
    category,
    title,
    purpose,
    achievementDetails,
    status: 'under_review',
  });

  await CredentialAuditLog.create({
    entityType: 'certificate_request',
    entityId: reqDoc._id,
    action: 'faculty_recommended',
    actor: req.user._id,
    targetStudent: student,
    details: `Faculty recommended ${category} certificate: ${title}`,
  });

  return res.status(201).json({
    success: true,
    message: 'Certificate recommendation submitted for admin approval.',
    data: reqDoc,
  });
});

/**
 * PATCH /api/v1/certificates/requests/:id/review  (Admin only)
 */
const reviewRequest = asyncHandler(async (req, res) => {
  const reqDoc = await CertificateRequest.findById(req.params.id);
  if (!reqDoc) throw ApiError.notFound('Certificate request not found.');

  if (!['pending', 'under_review'].includes(reqDoc.status)) {
    throw ApiError.badRequest(`Cannot review a request in '${reqDoc.status}' status.`);
  }

  const { status, rejectionReason } = req.body;
  if (status === 'rejected' && (!rejectionReason || rejectionReason.trim().length < 3)) {
    throw ApiError.badRequest('Rejection reason is required when rejecting a request.');
  }

  reqDoc.status = status;
  reqDoc.reviewedBy = req.user._id;
  reqDoc.reviewedAt = new Date();
  if (status === 'rejected') reqDoc.rejectionReason = rejectionReason.trim();
  await reqDoc.save();

  await CredentialAuditLog.create({
    entityType: 'certificate_request',
    entityId: reqDoc._id,
    action: status === 'approved' ? 'request_approved' : status === 'rejected' ? 'request_rejected' : 'request_under_review',
    actor: req.user._id,
    targetStudent: reqDoc.student,
    details: status === 'rejected' ? `Rejected: ${reqDoc.rejectionReason}` : `Marked ${status}`,
  });

  if (status === 'approved' || status === 'rejected') {
    await createAndEmitNotification({
      recipient: reqDoc.student,
      category: 'academic_alert',
      severity: status === 'approved' ? 'present' : 'absent',
      priority: 'high',
      eventKey: `cert:rev:${reqDoc._id}:${status}`,
      relatedEntity: { model: 'CertificateRequest', id: reqDoc._id },
      title: status === 'approved' ? `Certificate Approved: ${reqDoc.title}` : `Certificate Rejected: ${reqDoc.title}`,
      message:
        status === 'approved'
          ? `Your certificate request "${reqDoc.title}" has been approved and is ready for issuance.`
          : `Your certificate request "${reqDoc.title}" was rejected. Reason: ${reqDoc.rejectionReason}`,
      link: '/portal/credentials',
      essential: true,
    });
  }

  return res.status(200).json({
    success: true,
    message: `Certificate request ${status}.`,
    data: reqDoc,
  });
});

/**
 * POST /api/v1/certificates/requests/:id/issue  (Admin only — concurrency-safe)
 */
const issueCertificate = asyncHandler(async (req, res) => {
  const reqDoc = await CertificateRequest.findById(req.params.id);
  if (!reqDoc) throw ApiError.notFound('Certificate request not found.');

  if (!['pending', 'under_review', 'approved'].includes(reqDoc.status)) {
    throw ApiError.conflict(`Certificate cannot be issued from '${reqDoc.status}' status.`);
  }

  const [studentUser, profile] = await Promise.all([
    User.findById(reqDoc.student),
    StudentProfile.findOne({ user: reqDoc.student }).populate('department', 'name code'),
  ]);
  if (!studentUser) throw ApiError.notFound('Student account not found.');

  let cert;
  try {
    cert = await IssuedCertificate.create({
      request: reqDoc._id,
      student: reqDoc.student,
      certificateNumber: generateCertNumber(),
      verificationId: generateVerificationId(),
      category: reqDoc.category,
      status: 'valid',
      issuedAt: new Date(),
      expiresAt: req.body?.expiresAt ? new Date(req.body.expiresAt) : null,
      issuedBy: req.user._id,
      snapshot: {
        institutionName: req.body?.institutionName || 'SMART CAMPUS UNIVERSITY (DEMO)',
        title: reqDoc.title,
        recipientName: studentUser.name,
        registrationNo: profile?.enrollmentNo || profile?.rollNumber || 'N/A',
        departmentName: profile?.department?.name || 'General Studies',
        category: reqDoc.category,
        description:
          req.body?.description ||
          reqDoc.achievementDetails ||
          `Awarded for ${reqDoc.purpose} (DEMO / SAMPLE RECORD).`,
        signatoryName: req.body?.signatoryName || 'Office of Academic Registrar (SAMPLE)',
        signatoryTitle: req.body?.signatoryTitle || 'Authorized Academic Signatory (DEMO)',
        isDemo: true,
      },
    });
  } catch (err) {
    if (err && err.code === 11000) {
      throw ApiError.conflict('Certificate has already been issued for this request.');
    }
    throw err;
  }

  reqDoc.status = 'issued';
  reqDoc.reviewedBy = reqDoc.reviewedBy || req.user._id;
  reqDoc.reviewedAt = reqDoc.reviewedAt || new Date();
  reqDoc.issuedCertificate = cert._id;
  await reqDoc.save();

  await CredentialAuditLog.create({
    entityType: 'issued_certificate',
    entityId: cert._id,
    action: 'certificate_issued',
    actor: req.user._id,
    targetStudent: reqDoc.student,
    details: `Issued certificate ${cert.certificateNumber} for request ${reqDoc._id}.`,
  });

  await createAndEmitNotification({
    recipient: reqDoc.student,
    category: 'academic_alert',
    severity: 'present',
    priority: 'high',
    eventKey: `cert:issued:${cert._id}`,
    relatedEntity: { model: 'IssuedCertificate', id: cert._id },
    title: `Certificate Issued: ${cert.snapshot.title}`,
    message: `Your certificate "${cert.snapshot.title}" (${cert.certificateNumber}) has been issued and is ready to download.`,
    link: '/portal/credentials',
    essential: true,
  });

  return res.status(201).json({
    success: true,
    message: 'Certificate issued successfully.',
    data: cert,
  });
});

/**
 * GET /api/v1/certificates/issued
 */
const listIssued = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, {
    allowedSortFields: ['issuedAt', 'status'],
    defaultSort: '-issuedAt',
  });

  const filter = {};
  if (req.user.role === 'student') filter.student = req.user._id;
  else if (req.query.status) filter.status = req.query.status;

  const [items, total] = await Promise.all([
    IssuedCertificate.find(filter)
      .populate('student', 'name email')
      .populate('issuedBy', 'name role')
      .sort({ issuedAt: -1 })
      .skip(skip)
      .limit(limit),
    IssuedCertificate.countDocuments(filter),
  ]);

  return sendPaginatedResponse(res, { data: items, page, limit, total });
});

/**
 * PATCH /api/v1/certificates/issued/:id/revoke  (Admin only)
 */
const revokeIssuedCertificate = asyncHandler(async (req, res) => {
  const cert = await IssuedCertificate.findById(req.params.id);
  if (!cert) throw ApiError.notFound('Issued certificate not found.');
  if (cert.status === 'revoked') throw ApiError.badRequest('Certificate is already revoked.');

  cert.status = 'revoked';
  cert.revokedAt = new Date();
  cert.revokedBy = req.user._id;
  cert.revocationReason = req.body.reason;
  await cert.save();

  await CertificateRequest.updateOne(
    { _id: cert.request },
    { $set: { status: 'revoked' } }
  );

  await CredentialAuditLog.create({
    entityType: 'issued_certificate',
    entityId: cert._id,
    action: 'certificate_revoked',
    actor: req.user._id,
    targetStudent: cert.student,
    details: `Revoked ${cert.certificateNumber}: ${req.body.reason}`,
  });

  await createAndEmitNotification({
    recipient: cert.student,
    category: 'academic_alert',
    severity: 'warning',
    priority: 'urgent',
    eventKey: `cert:revoked:${cert._id}`,
    relatedEntity: { model: 'IssuedCertificate', id: cert._id },
    title: `Certificate Revoked: ${cert.snapshot.title}`,
    message: `Your certificate (${cert.certificateNumber}) has been revoked. Reason: ${req.body.reason}`,
    link: '/portal/credentials',
    essential: true,
  });

  return res.status(200).json({
    success: true,
    message: 'Certificate revoked.',
    data: cert,
  });
});

/**
 * GET /api/v1/certificates/issued/:id/pdf  (Student owner or Admin)
 */
const downloadCertificatePdf = asyncHandler(async (req, res) => {
  const cert = await IssuedCertificate.findById(req.params.id);
  if (!cert) throw ApiError.notFound('Issued certificate not found.');

  if (req.user.role !== 'admin' && String(cert.student) !== String(req.user._id)) {
    throw ApiError.forbidden('You can only download your own certificates.');
  }

  const buffer = await generateCertificatePdfBuffer(cert, getVerifyUrl(cert.verificationId));
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${cert.certificateNumber}.pdf"`);
  res.setHeader('Cache-Control', 'no-store');
  return res.status(200).send(buffer);
});

module.exports = {
  listTemplates,
  createTemplate,
  listRequests,
  submitRequest,
  cancelRequest,
  recommendCertificate,
  reviewRequest,
  issueCertificate,
  listIssued,
  revokeIssuedCertificate,
  downloadCertificatePdf,
};
