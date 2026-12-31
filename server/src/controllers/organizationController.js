import { asyncHandler } from '../utils/asyncHandler.js';
import { getRequestMeta } from '../services/auditService.js';
import * as organizationService from '../services/organizationService.js';

export const getOrganization = asyncHandler(async (req, res) => {
  const organization = await organizationService.getOrganizationDetails(req.organizationId);

  res.status(200).json({
    success: true,
    data: { organization },
  });
});

export const updateOrganization = asyncHandler(async (req, res) => {
  const organization = await organizationService.updateOrganizationDetails(
    req.organizationId,
    req.user,
    req.body,
    getRequestMeta(req)
  );

  res.status(200).json({
    success: true,
    message: 'Organization updated successfully',
    data: { organization },
  });
});

export const listMembers = asyncHandler(async (req, res) => {
  const members = await organizationService.listOrganizationMembers(req.organizationId);

  res.status(200).json({
    success: true,
    data: { members },
  });
});

export const addMember = asyncHandler(async (req, res) => {
  const member = await organizationService.addOrganizationMember(
    req.organizationId,
    req.user,
    req.body,
    getRequestMeta(req)
  );

  res.status(201).json({
    success: true,
    message: 'Team member added successfully',
    data: { member },
  });
});

export const updateMember = asyncHandler(async (req, res) => {
  const member = await organizationService.updateOrganizationMember(
    req.organizationId,
    req.user,
    req.params.memberId,
    req.body,
    getRequestMeta(req)
  );

  res.status(200).json({
    success: true,
    message: 'Team member updated successfully',
    data: { member },
  });
});
