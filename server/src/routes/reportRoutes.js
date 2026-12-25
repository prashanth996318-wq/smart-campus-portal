const express = require('express');
const controller = require('../controllers/reportController');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/authorize');
const validate = require('../middleware/validate');
const { reportExportLimiter } = require('../middleware/rateLimiter');
const { reportQuerySchema, exportParamSchema } = require('../validators/reportValidators');

const router = express.Router();

router.use(protect);

router.get('/filters', authorize('admin', 'faculty', 'student'), controller.getFilterOptions);
router.get('/overview', authorize('admin'), validate(reportQuerySchema), controller.getOverview);
router.get('/attendance', authorize('admin', 'faculty'), validate(reportQuerySchema), controller.getAttendance);
router.get('/academics', authorize('admin', 'faculty'), validate(reportQuerySchema), controller.getAcademics);
router.get('/fees', authorize('admin'), validate(reportQuerySchema), controller.getFees);
router.get('/faculty', authorize('admin', 'faculty'), validate(reportQuerySchema), controller.getFaculty);
router.get('/complaints', authorize('admin'), validate(reportQuerySchema), controller.getComplaints);
router.get('/credentials', authorize('admin'), validate(reportQuerySchema), controller.getCredentials);
router.get('/my-progress', authorize('student'), validate(reportQuerySchema), controller.getMyProgress);

router.get(
  '/:type/export/pdf',
  authorize('admin', 'faculty', 'student'),
  reportExportLimiter,
  validate(exportParamSchema),
  controller.exportReportPdf
);
router.get(
  '/:type/export/csv',
  authorize('admin', 'faculty', 'student'),
  reportExportLimiter,
  validate(exportParamSchema),
  controller.exportReportCsv
);

module.exports = router;
