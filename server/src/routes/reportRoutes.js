import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { requireOrganization } from '../middleware/organization.js';
import { requirePermission } from '../middleware/roles.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { getRequestMeta } from '../services/auditService.js';
import { DATE_PRESETS } from '../utils/dateRanges.js';
import { REPORT_TYPES } from '../models/Report.js';
import * as reportService from '../services/reports/reportService.js';

const router = Router();

const createReportSchema = {
  body: z.object({
    reportType: z.enum(REPORT_TYPES).optional().default('monthly'),
    period: z.enum(DATE_PRESETS).optional().default('this_month'),
    startDate: z.string().optional(),
    endDate: z.string().optional(),
    title: z.string().trim().max(180).optional(),
  }),
};

router.use(requireAuth, requireOrganization);

router.post(
  '/',
  requirePermission('reports:generate'),
  validate(createReportSchema),
  asyncHandler(async (req, res) => {
    const report = await reportService.generateReport(
      req.organization,
      req.user,
      req.body,
      getRequestMeta(req)
    );
    res.status(201).json({
      success: true,
      message: 'Financial report generated successfully',
      data: { report },
    });
  })
);

router.get(
  '/',
  requirePermission('reports:read'),
  asyncHandler(async (req, res) => {
    const reports = await reportService.listReports(req.organizationId);
    res.status(200).json({ success: true, data: { reports } });
  })
);

router.get(
  '/:id/export',
  requirePermission('reports:read'),
  asyncHandler(async (req, res) => {
    const report = await reportService.getReportById(req.organizationId, req.params.id);
    const format = req.query.format === 'csv' ? 'csv' : 'pdf';

    if (format === 'csv') {
      const csv = reportService.buildReportCsv(report);
      const safeName = report.title.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 60);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}.csv"`);
      return res.status(200).send(csv);
    }

    return reportService.streamReportPdf(report, res);
  })
);

router.get(
  '/:id',
  requirePermission('reports:read'),
  asyncHandler(async (req, res) => {
    const report = await reportService.getReportById(req.organizationId, req.params.id);
    res.status(200).json({ success: true, data: { report } });
  })
);

export default router;
