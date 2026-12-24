const express = require('express');
const controller = require('../controllers/intelligenceController');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/authorize');
const validate = require('../middleware/validate');
const {
  calculatorSchema,
  updateConfigSchema,
  createNoteSchema,
  updateNoteSchema,
} = require('../validators/intelligenceValidators');

const router = express.Router();

router.use(protect);

router.get('/me', authorize('student'), controller.getMyIntelligence);
router.post('/calculator', validate(calculatorSchema), controller.runCalculator);
router.get('/faculty', authorize('faculty', 'admin'), controller.getFacultyDashboardIntelligence);
router.get('/admin', authorize('admin'), controller.getAdminDashboardIntelligence);
router.get('/config', controller.getConfig);
router.patch('/config', authorize('admin'), validate(updateConfigSchema), controller.updateConfig);
router.post('/notes', authorize('faculty', 'admin'), validate(createNoteSchema), controller.createNote);
router.patch('/notes/:id', authorize('faculty', 'admin'), validate(updateNoteSchema), controller.updateNote);

module.exports = router;
