const express = require('express');
const controller = require('../controllers/digitalIdController');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/authorize');
const validate = require('../middleware/validate');
const {
  idParamSchema,
  issueDigitalIdSchema,
  revokeSchema,
} = require('../validators/credentialValidators');

const router = express.Router();

router.use(protect);

router.get('/me', authorize('student'), controller.getMyDigitalId);
router.get('/', authorize('admin'), controller.listDigitalIds);
router.post('/', authorize('admin'), validate(issueDigitalIdSchema), controller.issueDigitalId);
router.post('/:id/reissue', authorize('admin'), validate(idParamSchema), controller.reissueDigitalId);
router.patch('/:id/revoke', authorize('admin'), validate(revokeSchema), controller.revokeDigitalId);
router.get('/:id/pdf', authorize('admin', 'student'), validate(idParamSchema), controller.downloadDigitalIdPdf);
router.get('/:id/history', authorize('admin'), validate(idParamSchema), controller.getDigitalIdHistory);

module.exports = router;
