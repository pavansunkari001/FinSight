import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { requireOrganization } from '../middleware/organization.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiError } from '../utils/ApiError.js';
import * as notificationService from '../services/notificationService.js';

const router = Router();

router.use(requireAuth, requireOrganization);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    if (req.query.sync === 'true') {
      await notificationService.syncOverdueInvoiceNotifications(req.organizationId);
    }
    const result = await notificationService.listNotifications(req.organizationId, {
      unreadOnly: req.query.unreadOnly === 'true',
      limit: Number.parseInt(req.query.limit, 10) || 50,
    });
    res.status(200).json({ success: true, data: result });
  })
);

router.patch(
  '/read-all',
  asyncHandler(async (req, res) => {
    const result = await notificationService.markAllNotificationsRead(req.organizationId);
    res.status(200).json({ success: true, data: result });
  })
);

router.patch(
  '/:id/read',
  asyncHandler(async (req, res) => {
    const updated = await notificationService.markNotificationRead(
      req.organizationId,
      req.params.id
    );
    if (!updated) {
      throw ApiError.notFound('Notification not found', 'NOTIFICATION_NOT_FOUND');
    }
    res.status(200).json({ success: true, data: { notification: updated } });
  })
);

export default router;
