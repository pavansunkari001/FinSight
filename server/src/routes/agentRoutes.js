import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { requireOrganization } from '../middleware/organization.js';
import { requirePermission } from '../middleware/roles.js';
import * as agentController from '../controllers/agentController.js';

const router = Router();

router.use(requireAuth, requireOrganization, requirePermission('ai:use'));

router.post('/chat', agentController.validateChat, agentController.chat);
router.get('/conversations', agentController.listConversations);
router.get('/conversations/:id', agentController.getConversation);
router.delete('/conversations/:id', agentController.removeConversation);

export default router;
