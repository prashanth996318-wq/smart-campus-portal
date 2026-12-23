const express = require('express');
const controller = require('../controllers/userController');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/authorize');
const validate = require('../middleware/validate');
const { idParamSchema } = require('../validators/academicValidators');
const {
  createUserSchema,
  updateUserSchema,
  listUserQuerySchema,
} = require('../validators/campusValidators');

const router = express.Router();

router.use(protect, authorize('admin'));

router.get('/', validate(listUserQuerySchema), controller.listUsers);
router.get('/:id', validate(idParamSchema), controller.getUserById);
router.post('/', validate(createUserSchema), controller.createUser);
router.patch('/:id', validate(updateUserSchema), controller.updateUser);
router.delete('/:id', validate(idParamSchema), controller.deleteUser);

module.exports = router;
