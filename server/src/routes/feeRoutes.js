const express = require('express');
const controller = require('../controllers/feeController');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/authorize');
const validate = require('../middleware/validate');
const { idParamSchema } = require('../validators/academicValidators');
const {
  createFeeSchema,
  updateFeeSchema,
  recordFeePaymentSchema,
  listFeeQuerySchema,
} = require('../validators/campusValidators');

const router = express.Router();

router.use(protect);

router.get('/summary', authorize('admin', 'student'), validate(listFeeQuerySchema), controller.getFeeSummary);
router.get('/', authorize('admin', 'student'), validate(listFeeQuerySchema), controller.listFees);
router.get('/:id', authorize('admin', 'student'), validate(idParamSchema), controller.getFeeById);

router.post('/', authorize('admin'), validate(createFeeSchema), controller.createFee);
router.patch('/:id', authorize('admin'), validate(updateFeeSchema), controller.updateFee);
router.post('/:id/payments', authorize('admin'), validate(recordFeePaymentSchema), controller.recordPayment);
router.delete('/:id', authorize('admin'), validate(idParamSchema), controller.deleteFee);

module.exports = router;
