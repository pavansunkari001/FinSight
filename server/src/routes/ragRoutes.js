import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { requireOrganization } from '../middleware/organization.js';
import { requirePermission } from '../middleware/roles.js';
import { validate } from '../middleware/validate.js';
import * as ragController from '../controllers/ragController.js';
import { ragAskSchema, ragSearchSchema, reindexDocSchema } from '../validators/ragValidators.js';

const router = Router();

router.use(requireAuth, requireOrganization);

router.post('/search', requirePermission('ai:use'), validate(ragSearchSchema), ragController.search);
router.post('/ask', requirePermission('ai:use'), validate(ragAskSchema), ragController.ask);
router.post(
  '/reindex/:documentId',
  requirePermission('documents:write'),
  validate(reindexDocSchema),
  ragController.reindex
);

export default router;
