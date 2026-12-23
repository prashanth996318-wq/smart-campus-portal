const express = require('express');
const controller = require('../controllers/departmentController');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/authorize');
const validate = require('../middleware/validate');
const {
  idParamSchema,
  createDepartmentSchema,
  updateDepartmentSchema,
  listDepartmentQuerySchema,
} = require('../validators/academicValidators');

const router = express.Router();

router.use(protect);

router.get('/', validate(listDepartmentQuerySchema), controller.listDepartments);
router.get('/:id', validate(idParamSchema), controller.getDepartmentById);
router.post('/', authorize('admin'), validate(createDepartmentSchema), controller.createDepartment);
router.patch('/:id', authorize('admin'), validate(updateDepartmentSchema), controller.updateDepartment);
router.delete('/:id', authorize('admin'), validate(idParamSchema), controller.deleteDepartment);

module.exports = router;
