import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { requireOrganization } from '../middleware/organization.js';
import { requirePermission } from '../middleware/roles.js';
import { validate } from '../middleware/validate.js';
import * as financeController from '../controllers/financeController.js';
import { financePeriodSchema } from '../validators/financeValidators.js';

const router = Router();

router.use(requireAuth, requireOrganization, requirePermission('transactions:read'));

router.get('/summary', validate(financePeriodSchema), financeController.summary);
router.get('/revenue', validate(financePeriodSchema), financeController.revenue);
router.get('/expenses', validate(financePeriodSchema), financeController.expenses);
router.get('/cash-flow', validate(financePeriodSchema), financeController.cashFlow);

export default router;
