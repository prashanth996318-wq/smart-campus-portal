const express = require('express');
const controller = require('../controllers/timetableController');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/authorize');
const validate = require('../middleware/validate');
const {
  idParamSchema,
  createTimetableSchema,
  updateTimetableSchema,
  listTimetableQuerySchema,
} = require('../validators/academicValidators');

const router = express.Router();

router.use(protect);

router.get('/my', controller.getMyTimetable);
router.get('/', validate(listTimetableQuerySchema), controller.listTimetable);
router.get('/:id', validate(idParamSchema), controller.getTimetableSlotById);
router.post('/', authorize('admin'), validate(createTimetableSchema), controller.createTimetableSlot);
router.patch('/:id', authorize('admin'), validate(updateTimetableSchema), controller.updateTimetableSlot);
router.delete('/:id', authorize('admin'), validate(idParamSchema), controller.deleteTimetableSlot);

module.exports = router;
