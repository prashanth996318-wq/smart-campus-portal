const express = require('express');
const authController = require('../controllers/authController');
const { protect, optionalAuth } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { authLimiter } = require('../middleware/rateLimiter');
const {
  registerSchema,
  loginSchema,
  refreshSchema,
  updateMeSchema,
  changePasswordSchema,
} = require('../validators/authValidators');

const router = express.Router();

router.post('/register', authLimiter, validate(registerSchema), authController.register);
router.post('/login', authLimiter, validate(loginSchema), authController.login);
router.post('/refresh', authLimiter, validate(refreshSchema), authController.refresh);
router.post('/logout', optionalAuth, authController.logout);

router.get('/me', protect, authController.getMe);
router.patch('/me', protect, validate(updateMeSchema), authController.updateMe);
router.patch(
  '/change-password',
  protect,
  authLimiter,
  validate(changePasswordSchema),
  authController.changePassword
);

module.exports = router;
