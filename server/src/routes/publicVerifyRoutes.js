const express = require('express');
const controller = require('../controllers/publicVerifyController');
const { publicVerifyLimiter } = require('../middleware/rateLimiter');
const validate = require('../middleware/validate');
const { verifyParamSchema } = require('../validators/credentialValidators');

const router = express.Router();

router.use(publicVerifyLimiter);

router.get('/student-id/:verificationId', validate(verifyParamSchema), controller.verifyStudentId);
router.get('/certificate/:verificationId', validate(verifyParamSchema), controller.verifyCertificate);

module.exports = router;
