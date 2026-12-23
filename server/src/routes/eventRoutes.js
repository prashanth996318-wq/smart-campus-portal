const express = require('express');
const controller = require('../controllers/eventController');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/authorize');
const validate = require('../middleware/validate');
const { idParamSchema } = require('../validators/academicValidators');
const {
  createEventSchema,
  updateEventSchema,
  listEventQuerySchema,
} = require('../validators/campusValidators');

const router = express.Router();

router.use(protect);

router.get('/', validate(listEventQuerySchema), controller.listEvents);
router.get('/:id', validate(idParamSchema), controller.getEventById);

router.post('/', authorize('admin'), validate(createEventSchema), controller.createEvent);
router.patch('/:id/publish', authorize('admin'), validate(idParamSchema), controller.publishEvent);
router.patch('/:id', authorize('admin'), validate(updateEventSchema), controller.updateEvent);
router.delete('/:id', authorize('admin'), validate(idParamSchema), controller.deleteEvent);

router.post('/:id/rsvp', validate(idParamSchema), controller.rsvpEvent);
router.delete('/:id/rsvp', validate(idParamSchema), controller.cancelRsvp);

module.exports = router;
