const express = require('express');
const controller = require('../controllers/attendanceController');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/authorize');
const validate = require('../middleware/validate');
const {
  idParamSchema,
  createAttendanceSchema,
  bulkAttendanceSchema,
  updateAttendanceSchema,
  listAttendanceQuerySchema,
} = require('../validators/academicValidators');

const router = express.Router();

router.use(protect);

router.get('/report', validate(listAttendanceQuerySchema), controller.getAttendanceReport);
router.get('/', validate(listAttendanceQuerySchema), controller.listAttendance);
router.post('/bulk', authorize('admin', 'faculty'), validate(bulkAttendanceSchema), controller.markBulkAttendance);
router.post('/', authorize('admin', 'faculty'), validate(createAttendanceSchema), controller.markAttendance);
router.patch('/:id', authorize('admin', 'faculty'), validate(updateAttendanceSchema), controller.updateAttendance);
router.delete('/:id', authorize('admin', 'faculty'), validate(idParamSchema), controller.deleteAttendance);

module.exports = router;
