import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { requireOrganization } from '../middleware/organization.js';
import { requirePermission } from '../middleware/roles.js';
import { validate } from '../middleware/validate.js';
import * as invoiceController from '../controllers/invoiceController.js';
import {
  createInvoiceSchema,
  invoiceIdSchema,
  listInvoicesSchema,
  updateInvoiceSchema,
} from '../validators/invoiceValidators.js';

const router = Router();

router.use(requireAuth, requireOrganization);

// Static paths must precede /:id
router.get('/overdue', requirePermission('invoices:read'), invoiceController.overdue);
router.get('/summary', requirePermission('invoices:read'), invoiceController.summary);
router.get('/parties', requirePermission('invoices:read'), invoiceController.parties);

router.post(
  '/',
  requirePermission('invoices:write'),
  validate(createInvoiceSchema),
  invoiceController.create
);
router.get(
  '/',
  requirePermission('invoices:read'),
  validate(listInvoicesSchema),
  invoiceController.list
);
router.get(
  '/:id',
  requirePermission('invoices:read'),
  validate(invoiceIdSchema),
  invoiceController.getOne
);
router.put(
  '/:id',
  requirePermission('invoices:write'),
  validate(updateInvoiceSchema),
  invoiceController.update
);
router.delete(
  '/:id',
  requirePermission('invoices:delete'),
  validate(invoiceIdSchema),
  invoiceController.remove
);

export default router;
