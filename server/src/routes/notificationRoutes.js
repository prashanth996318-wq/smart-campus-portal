const express = require('express');
const controller = require('../controllers/notificationController');
const { protect } = require('../middleware/auth');
const validate = require('../middleware/validate');
const {
  notificationIdParamSchema,
  listNotificationsQuerySchema,
  updatePreferencesSchema,
} = require('../validators/notificationValidators');

const router = express.Router();

router.use(protect);

router.get('/preferences', controller.getPreferences);
router.patch('/preferences', validate(updatePreferencesSchema), controller.updatePreferences);
router.post('/reminders/sync', controller.syncReminders);
router.get('/unread-count', controller.getUnreadCount);
router.patch('/read-all', controller.markAllAsRead);
router.get('/', validate(listNotificationsQuerySchema), controller.listNotifications);
router.patch('/:id/read', validate(notificationIdParamSchema), controller.markAsRead);
router.delete('/:id', validate(notificationIdParamSchema), controller.deleteNotification);

module.exports = router;
