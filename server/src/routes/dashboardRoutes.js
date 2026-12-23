const express = require('express');
const controller = require('../controllers/dashboardController');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/authorize');

const router = express.Router();

router.use(protect);

router.get('/admin', authorize('admin'), controller.getAdminDashboard);
router.get('/faculty', authorize('faculty'), controller.getFacultyDashboard);
router.get('/student', authorize('student'), controller.getStudentDashboard);

module.exports = router;
