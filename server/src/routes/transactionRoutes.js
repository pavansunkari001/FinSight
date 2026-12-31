import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { requireOrganization } from '../middleware/organization.js';
import { requirePermission } from '../middleware/roles.js';
import { validate } from '../middleware/validate.js';
import * as transactionController from '../controllers/transactionController.js';
import {
  createTransactionSchema,
  importCsvSchema,
  listTransactionsSchema,
  transactionIdSchema,
  updateTransactionSchema,
} from '../validators/financeValidators.js';

const router = Router();

router.use(requireAuth, requireOrganization);

// Defined before /:id so Express doesn't treat "export" or "import" as ObjectIds
router.get(
  '/export',
  requirePermission('transactions:read'),
  validate(listTransactionsSchema),
  transactionController.exportCsv
);
router.post(
  '/import',
  requirePermission('transactions:write'),
  validate(importCsvSchema),
  transactionController.importCsv
);

router.post(
  '/',
  requirePermission('transactions:write'),
  validate(createTransactionSchema),
  transactionController.create
);
router.get(
  '/',
  requirePermission('transactions:read'),
  validate(listTransactionsSchema),
  transactionController.list
);
router.get(
  '/:id',
  requirePermission('transactions:read'),
  validate(transactionIdSchema),
  transactionController.getOne
);
router.put(
  '/:id',
  requirePermission('transactions:write'),
  validate(updateTransactionSchema),
  transactionController.update
);
router.delete(
  '/:id',
  requirePermission('transactions:delete'),
  validate(transactionIdSchema),
  transactionController.remove
);

export default router;
