const express = require('express');
const controller = require('../controllers/pushController');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/authorize');
const validate = require('../middleware/validate');
const { pushTestLimiter } = require('../middleware/rateLimiter');
const {
  subscribeSchema,
  unsubscribeEndpointSchema,
  subscriptionIdParamSchema,
} = require('../validators/pushValidators');

const router = express.Router();

router.use(protect, authorize('admin', 'faculty', 'student'));

router.get('/public-key', controller.getPublicKey);
router.get('/status', controller.getStatus);
router.get('/devices', controller.listDevices);
router.post('/subscribe', validate(subscribeSchema), controller.subscribe);
router.post('/unsubscribe-endpoint', validate(unsubscribeEndpointSchema), controller.unsubscribeEndpoint);
router.delete('/subscriptions/:id', validate(subscriptionIdParamSchema), controller.unsubscribeDevice);
router.post('/test', pushTestLimiter, controller.sendTest);

module.exports = router;
