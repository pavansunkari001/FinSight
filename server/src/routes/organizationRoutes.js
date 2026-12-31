import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { requireOrganization } from '../middleware/organization.js';
import { requirePermission } from '../middleware/roles.js';
import { validate } from '../middleware/validate.js';
import * as organizationController from '../controllers/organizationController.js';
import {
  updateOrganizationSchema,
  addMemberSchema,
  updateMemberSchema,
} from '../validators/authValidators.js';

const router = Router();

// Every organization endpoint requires authentication + tenant scope verification
router.use(requireAuth, requireOrganization);

router.get('/', requirePermission('organization:read'), organizationController.getOrganization);
router.patch(
  '/',
  requirePermission('organization:update'),
  validate(updateOrganizationSchema),
  organizationController.updateOrganization
);

router.get('/members', requirePermission('members:read'), organizationController.listMembers);
router.post(
  '/members',
  requirePermission('members:manage'),
  validate(addMemberSchema),
  organizationController.addMember
);
router.patch(
  '/members/:memberId',
  requirePermission('members:manage'),
  validate(updateMemberSchema),
  organizationController.updateMember
);

export default router;
