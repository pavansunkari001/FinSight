import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { requireOrganization } from '../middleware/organization.js';
import { requirePermission } from '../middleware/roles.js';
import { handleUploadMiddleware } from '../middleware/upload.js';
import * as documentController from '../controllers/documentController.js';

const router = Router();

router.use(requireAuth, requireOrganization);

router.post(
  '/upload',
  requirePermission('documents:write'),
  handleUploadMiddleware,
  documentController.upload
);
router.get('/', requirePermission('documents:read'), documentController.list);
router.get('/:id', requirePermission('documents:read'), documentController.getOne);
router.get('/:id/download', requirePermission('documents:read'), documentController.download);
router.post('/:id/reprocess', requirePermission('documents:write'), documentController.reprocess);
router.delete('/:id', requirePermission('documents:delete'), documentController.remove);

export default router;
