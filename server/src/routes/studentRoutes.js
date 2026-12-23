const express = require('express');
const controller = require('../controllers/studentController');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/authorize');
const validate = require('../middleware/validate');
const {
  idParamSchema,
  createStudentSchema,
  updateStudentSchema,
  listStudentQuerySchema,
} = require('../validators/academicValidators');

const router = express.Router();

router.use(protect);

router.get('/', authorize('admin', 'faculty'), validate(listStudentQuerySchema), controller.listStudents);
router.get('/:id', validate(idParamSchema), controller.getStudentById);
router.post('/', authorize('admin'), validate(createStudentSchema), controller.createStudent);
router.patch('/:id', authorize('admin'), validate(updateStudentSchema), controller.updateStudent);
router.delete('/:id', authorize('admin'), validate(idParamSchema), controller.deleteStudent);

module.exports = router;
