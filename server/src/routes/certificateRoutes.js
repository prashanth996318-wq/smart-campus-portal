const express = require('express');
const controller = require('../controllers/certificateController');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/authorize');
const validate = require('../middleware/validate');
const {
  idParamSchema,
  createCertificateRequestSchema,
  facultyRecommendSchema,
  reviewCertificateRequestSchema,
  issueCertificateSchema,
  revokeSchema,
  createTemplateSchema,
} = require('../validators/credentialValidators');

const router = express.Router();

router.use(protect);

router.get('/templates', controller.listTemplates);
router.post('/templates', authorize('admin'), validate(createTemplateSchema), controller.createTemplate);

router.get('/requests', controller.listRequests);
router.post('/requests', authorize('student'), validate(createCertificateRequestSchema), controller.submitRequest);
router.patch('/requests/:id/cancel', authorize('student'), validate(idParamSchema), controller.cancelRequest);

router.post('/recommendations', authorize('faculty'), validate(facultyRecommendSchema), controller.recommendCertificate);

router.patch('/requests/:id/review', authorize('admin'), validate(reviewCertificateRequestSchema), controller.reviewRequest);
router.post('/requests/:id/issue', authorize('admin'), validate(issueCertificateSchema), controller.issueCertificate);

router.get('/issued', authorize('admin', 'student'), controller.listIssued);
router.patch('/issued/:id/revoke', authorize('admin'), validate(revokeSchema), controller.revokeIssuedCertificate);
router.get('/issued/:id/pdf', authorize('admin', 'student'), validate(idParamSchema), controller.downloadCertificatePdf);

module.exports = router;
