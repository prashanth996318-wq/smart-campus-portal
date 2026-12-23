const express = require('express');
const controller = require('../controllers/complaintController');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/authorize');
const validate = require('../middleware/validate');
const { idParamSchema } = require('../validators/academicValidators');
const {
  createComplaintSchema,
  updateComplaintStatusSchema,
  listComplaintQuerySchema,
} = require('../validators/campusValidators');

const router = express.Router();

router.use(protect);

router.get('/', validate(listComplaintQuerySchema), controller.listComplaints);
router.get('/:id', validate(idParamSchema), controller.getComplaintById);
router.post(
  '/',
  authorize('student', 'faculty'),
  validate(createComplaintSchema),
  controller.createComplaint
);
router.patch(
  '/:id/status',
  authorize('admin'),
  validate(updateComplaintStatusSchema),
  controller.updateComplaintStatus
);
router.delete('/:id', validate(idParamSchema), controller.deleteComplaint);

module.exports = router;
