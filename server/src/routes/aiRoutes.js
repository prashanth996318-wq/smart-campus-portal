const express = require('express');
const controller = require('../controllers/aiController');
const { protect } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { aiLimiter } = require('../middleware/rateLimiter');
const { chatSchema } = require('../validators/aiValidators');

const router = express.Router();

router.use(protect, aiLimiter);

router.post('/chat', validate(chatSchema), controller.chat);
router.get('/history', controller.getHistory);
router.delete('/history', controller.clearHistory);

module.exports = router;
