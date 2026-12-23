const express = require('express');
const controller = require('../controllers/courseController');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/authorize');
const validate = require('../middleware/validate');
const {
  idParamSchema,
  createCourseSchema,
  updateCourseSchema,
  listCourseQuerySchema,
} = require('../validators/academicValidators');

const router = express.Router();

router.use(protect);

router.get('/', validate(listCourseQuerySchema), controller.listCourses);
router.get('/:id', validate(idParamSchema), controller.getCourseById);
router.post('/', authorize('admin'), validate(createCourseSchema), controller.createCourse);
router.patch('/:id', authorize('admin'), validate(updateCourseSchema), controller.updateCourse);
router.delete('/:id', authorize('admin'), validate(idParamSchema), controller.deleteCourse);

module.exports = router;
