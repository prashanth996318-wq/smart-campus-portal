const express = require('express');
const controller = require('../controllers/facultyController');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/authorize');
const validate = require('../middleware/validate');
const {
  idParamSchema,
  createFacultySchema,
  updateFacultySchema,
  assignFacultyCoursesSchema,
  listFacultyQuerySchema,
} = require('../validators/academicValidators');

const router = express.Router();

router.use(protect);

router.get('/', validate(listFacultyQuerySchema), controller.listFaculty);
router.get('/:id', validate(idParamSchema), controller.getFacultyById);
router.post('/', authorize('admin'), validate(createFacultySchema), controller.createFaculty);
router.patch('/:id/courses', authorize('admin'), validate(assignFacultyCoursesSchema), controller.assignFacultyCourses);
router.patch('/:id', authorize('admin'), validate(updateFacultySchema), controller.updateFaculty);
router.delete('/:id', authorize('admin'), validate(idParamSchema), controller.deleteFaculty);

module.exports = router;
