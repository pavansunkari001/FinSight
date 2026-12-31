import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { requireOrganization } from '../middleware/organization.js';
import { requirePermission } from '../middleware/roles.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { getRequestMeta } from '../services/auditService.js';
import * as anomalyService from '../services/finance/anomalyService.js';

const router = Router();

const reviewSchema = {
  body: z.object({
    reviewStatus: z.enum(['pending_review', 'confirmed_issue', 'false_positive', 'resolved']),
    reviewNotes: z.string().trim().max(1000).optional().default(''),
  }),
};

router.use(requireAuth, requireOrganization);

router.post(
  '/scan',
  requirePermission('anomalies:read'),
  asyncHandler(async (req, res) => {
    const result = await anomalyService.runAnomalyScan(req.organizationId);
    res.status(200).json({ success: true, data: result });
  })
);

router.get(
  '/',
  requirePermission('anomalies:read'),
  asyncHandler(async (req, res) => {
    const result = await anomalyService.listAnomalies(req.organizationId, req.query);
    res.status(200).json({ success: true, data: result });
  })
);

router.get(
  '/:id',
  requirePermission('anomalies:read'),
  asyncHandler(async (req, res) => {
    const anomaly = await anomalyService.getAnomalyById(req.organizationId, req.params.id);
    res.status(200).json({ success: true, data: { anomaly } });
  })
);

router.patch(
  '/:id/review',
  requirePermission('anomalies:review'),
  validate(reviewSchema),
  asyncHandler(async (req, res) => {
    const anomaly = await anomalyService.reviewAnomaly(
      req.organizationId,
      req.user,
      req.params.id,
      req.body,
      getRequestMeta(req)
    );
    res.status(200).json({
      success: true,
      message: 'Anomaly review saved',
      data: { anomaly },
    });
  })
);

export default router;
