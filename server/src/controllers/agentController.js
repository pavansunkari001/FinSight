import { z } from 'zod';
import { DOCUMENT_TYPES } from '../utils/constants.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { validate } from '../middleware/validate.js';
import * as conversationService from '../services/agent/conversationService.js';

export const chatSchema = {
  body: z.object({
    message: z.string().trim().min(1, 'Message cannot be empty').max(2000),
    conversationId: z
      .string()
      .regex(/^[a-fA-F0-9]{24}$/, 'Invalid conversation ID')
      .optional(),
    documentType: z.enum(DOCUMENT_TYPES).optional(),
  }),
};

export const validateChat = validate(chatSchema);

export const chat = asyncHandler(async (req, res) => {
  const result = await conversationService.sendChatMessage(
    req.organizationId,
    req.organization,
    req.user,
    req.body
  );
  res.status(200).json({ success: true, data: result });
});

export const listConversations = asyncHandler(async (req, res) => {
  const conversations = await conversationService.listConversations(
    req.organizationId,
    req.user._id
  );
  res.status(200).json({ success: true, data: { conversations } });
});

export const getConversation = asyncHandler(async (req, res) => {
  const result = await conversationService.getConversationWithMessages(
    req.organizationId,
    req.user._id,
    req.params.id
  );
  res.status(200).json({ success: true, data: result });
});

export const removeConversation = asyncHandler(async (req, res) => {
  const result = await conversationService.deleteConversation(
    req.organizationId,
    req.user._id,
    req.params.id
  );
  res.status(200).json({
    success: true,
    message: 'Conversation deleted',
    data: result,
  });
});
