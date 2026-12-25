const DigitalIdentity = require('../models/DigitalIdentity');
const IssuedCertificate = require('../models/IssuedCertificate');
const asyncHandler = require('../utils/asyncHandler');

const setVerificationHeaders = (res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
};

/**
 * GET /api/v1/verify/student-id/:verificationId  (Public, rate-limited)
 * Returns minimal validity metadata ONLY (never photo, email, phone, attendance, grades, or fees).
 */
const verifyStudentId = asyncHandler(async (req, res) => {
  setVerificationHeaders(res);
  const identity = await DigitalIdentity.findOne({
    verificationId: req.params.verificationId,
  }).lean();

  if (!identity) {
    return res.status(404).json({
      success: false,
      data: {
        type: 'student_id',
        outcome: 'not_found',
        message: 'No matching digital student identity record was found.',
      },
    });
  }

  let outcome = identity.status === 'active' ? 'valid' : identity.status;
  if (outcome === 'valid' && new Date(identity.expiresAt).getTime() <= Date.now()) {
    outcome = 'expired';
  }

  return res.status(200).json({
    success: true,
    data: {
      type: 'student_id',
      outcome,
      cardNumber: identity.cardNumber,
      version: identity.version,
      institutionName: identity.snapshot.institutionName,
      studentName: identity.snapshot.studentName,
      registrationNo: identity.snapshot.registrationNo,
      departmentName: identity.snapshot.departmentName,
      programme: identity.snapshot.programme,
      academicYear: identity.snapshot.academicYear,
      issuedAt: identity.issuedAt,
      expiresAt: identity.expiresAt,
      isDemo: identity.snapshot.isDemo,
      disclaimer:
        'Verification confirms the current database record status; it does not guarantee physical possession.',
    },
  });
});

/**
 * GET /api/v1/verify/certificate/:verificationId  (Public, rate-limited)
 * Returns minimal institution-approved public verification metadata ONLY.
 */
const verifyCertificate = asyncHandler(async (req, res) => {
  setVerificationHeaders(res);
  const cert = await IssuedCertificate.findOne({
    verificationId: req.params.verificationId,
  }).lean();

  if (!cert) {
    return res.status(404).json({
      success: false,
      data: {
        type: 'certificate',
        outcome: 'not_found',
        message: 'No matching issued certificate record was found.',
      },
    });
  }

  let outcome = cert.status;
  if (outcome === 'valid' && cert.expiresAt && new Date(cert.expiresAt).getTime() <= Date.now()) {
    outcome = 'expired';
  }

  return res.status(200).json({
    success: true,
    data: {
      type: 'certificate',
      outcome,
      certificateNumber: cert.certificateNumber,
      institutionName: cert.snapshot.institutionName,
      title: cert.snapshot.title,
      category: cert.snapshot.category,
      recipientName: cert.snapshot.recipientName,
      departmentName: cert.snapshot.departmentName,
      issuedAt: cert.issuedAt,
      expiresAt: cert.expiresAt,
      isDemo: cert.snapshot.isDemo,
      disclaimer:
        'Verification confirms the current database record status; it does not authenticate unverified physical copies.',
    },
  });
});

module.exports = {
  verifyStudentId,
  verifyCertificate,
};
