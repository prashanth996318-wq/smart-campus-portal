const express = require('express');
const controller = require('../controllers/examController');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/authorize');
const validate = require('../middleware/validate');
const {
  idParamSchema,
  examIdParamSchema,
  resultIdParamSchema,
  createExamSchema,
  updateExamSchema,
  listExamQuerySchema,
  createExamResultSchema,
  bulkExamResultsSchema,
  updateExamResultSchema,
} = require('../validators/academicValidators');

const router = express.Router();

router.use(protect);

// Static result routes MUST precede /:id
router.get('/results/my', authorize('student'), controller.getMyResults);
router.patch(
  '/results/:resultId',
  authorize('admin', 'faculty'),
  validate(updateExamResultSchema),
  controller.updateExamResult
);
router.delete(
  '/results/:resultId',
  authorize('admin'),
  validate(resultIdParamSchema),
  controller.deleteExamResult
);

// Exams CRUD & publish
router.get('/', validate(listExamQuerySchema), controller.listExams);
router.get('/:id', validate(idParamSchema), controller.getExamById);
router.post('/', authorize('admin'), validate(createExamSchema), controller.createExam);
router.patch('/:id/publish', authorize('admin'), validate(idParamSchema), controller.publishExamResults);
router.patch('/:id', authorize('admin'), validate(updateExamSchema), controller.updateExam);
router.delete('/:id', authorize('admin'), validate(idParamSchema), controller.deleteExam);

// Exam results scoped under /:examId/results
router.get('/:examId/results', validate(examIdParamSchema), controller.getExamResults);
router.post(
  '/:examId/results/bulk',
  authorize('admin', 'faculty'),
  validate(bulkExamResultsSchema),
  controller.addBulkExamResults
);
router.post(
  '/:examId/results',
  authorize('admin', 'faculty'),
  validate(createExamResultSchema),
  controller.addExamResult
);

module.exports = router;
