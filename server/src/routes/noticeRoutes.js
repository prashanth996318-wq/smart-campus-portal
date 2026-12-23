const express = require('express');
const controller = require('../controllers/noticeController');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/authorize');
const validate = require('../middleware/validate');
const { idParamSchema } = require('../validators/academicValidators');
const {
  createNoticeSchema,
  updateNoticeSchema,
  listNoticeQuerySchema,
} = require('../validators/campusValidators');

const router = express.Router();

router.use(protect);

router.get('/', validate(listNoticeQuerySchema), controller.listNotices);
router.get('/:id', validate(idParamSchema), controller.getNoticeById);

router.post('/', authorize('admin'), validate(createNoticeSchema), controller.createNotice);
router.patch('/:id/publish', authorize('admin'), validate(idParamSchema), controller.publishNotice);
router.patch('/:id', authorize('admin'), validate(updateNoticeSchema), controller.updateNotice);
router.delete('/:id', authorize('admin'), validate(idParamSchema), controller.deleteNotice);

module.exports = router;
