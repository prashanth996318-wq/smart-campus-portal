const express = require('express');
const controller = require('../controllers/qrAttendanceController');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/authorize');
const { qrScanLimiter } = require('../middleware/rateLimiter');
const validate = require('../middleware/validate');
const {
  sessionIdParamSchema,
  createSessionSchema,
  scanQrSchema,
} = require('../validators/qrAttendanceValidators');

const router = express.Router();

router.use(protect);

router.post(
  '/sessions',
  authorize('faculty', 'admin'),
  validate(createSessionSchema),
  controller.startSession
);
router.get('/sessions', authorize('faculty', 'admin'), controller.listSessions);
router.get(
  '/sessions/:id',
  authorize('faculty', 'admin'),
  validate(sessionIdParamSchema),
  controller.getSessionDetails
);
router.post(
  '/sessions/:id/rotate',
  authorize('faculty', 'admin'),
  validate(sessionIdParamSchema),
  controller.rotateSessionToken
);
router.patch(
  '/sessions/:id/close',
  authorize('faculty', 'admin'),
  validate(sessionIdParamSchema),
  controller.closeSession
);

router.post(
  '/scan',
  authorize('student'),
  qrScanLimiter,
  validate(scanQrSchema),
  controller.scanCheckIn
);

module.exports = router;
