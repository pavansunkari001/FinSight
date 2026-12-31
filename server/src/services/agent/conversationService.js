import mongoose from 'mongoose';
import { Conversation } from '../../models/Conversation.js';
import { Message } from '../../models/Message.js';
import { ApiError } from '../../utils/ApiError.js';
import { answerQuestionFromDocuments } from '../rag/answerService.js';

// Phase 8 plugs its full OpenAI function-calling agent runner here cleanly
let agentRunner = null;
export const registerAgentRunner = (runnerFn) => {
  agentRunner = runnerFn;
};

const makeTitle = (text) => {
  const clean = String(text || '').trim().replace(/\s+/g, ' ');
  return clean.length > 64 ? `${clean.slice(0, 61)}...` : clean || 'Financial Analysis';
};

export const listConversations = async (organizationId, userId) => {
  const rows = await Conversation.find({
    organizationId,
    userId,
  })
    .sort({ lastMessageAt: -1 })
    .limit(50)
    .lean();

  return rows.map((c) => ({
    id: c._id.toString(),
    title: c.title,
    messageCount: c.messageCount,
    lastMessageAt: c.lastMessageAt,
    createdAt: c.createdAt,
  }));
};

export const getConversationWithMessages = async (organizationId, userId, conversationId) => {
  if (!mongoose.Types.ObjectId.isValid(conversationId)) {
    throw ApiError.badRequest('Invalid conversation ID', undefined, 'INVALID_ID');
  }

  const conversation = await Conversation.findOne({
    _id: conversationId,
    organizationId,
    userId,
  }).lean();

  if (!conversation) {
    throw ApiError.notFound('Conversation not found', 'CONVERSATION_NOT_FOUND');
  }

  const messages = await Message.find({
    organizationId,
    conversationId: conversation._id,
  })
    .sort({ createdAt: 1 })
    .limit(100)
    .lean();

  return {
    conversation: {
      id: conversation._id.toString(),
      title: conversation.title,
      messageCount: conversation.messageCount,
      lastMessageAt: conversation.lastMessageAt,
      createdAt: conversation.createdAt,
    },
    messages: messages.map((m) => ({
      id: m._id.toString(),
      role: m.role,
      content: m.content,
      citations: m.citations || [],
      toolActivity: m.toolActivity || [],
      meta: m.meta || {},
      createdAt: m.createdAt,
    })),
  };
};

export const deleteConversation = async (organizationId, userId, conversationId) => {
  if (!mongoose.Types.ObjectId.isValid(conversationId)) {
    throw ApiError.badRequest('Invalid conversation ID', undefined, 'INVALID_ID');
  }

  const conversation = await Conversation.findOneAndDelete({
    _id: conversationId,
    organizationId,
    userId,
  });

  if (!conversation) {
    throw ApiError.notFound('Conversation not found', 'CONVERSATION_NOT_FOUND');
  }

  await Message.deleteMany({ organizationId, conversationId: conversation._id });
  return { deletedId: conversation._id.toString() };
};

export const sendChatMessage = async (
  organizationId,
  organization,
  user,
  { conversationId, message, documentType }
) => {
  let conversation;
  let history = [];

  if (conversationId) {
    if (!mongoose.Types.ObjectId.isValid(conversationId)) {
      throw ApiError.badRequest('Invalid conversation ID', undefined, 'INVALID_ID');
    }
    conversation = await Conversation.findOne({
      _id: conversationId,
      organizationId,
      userId: user._id,
    });
    if (!conversation) {
      throw ApiError.notFound('Conversation not found', 'CONVERSATION_NOT_FOUND');
    }

    const recent = await Message.find({
      organizationId,
      conversationId: conversation._id,
    })
      .sort({ createdAt: -1 })
      .limit(10)
      .lean();
    history = recent.reverse().map((m) => ({ role: m.role, content: m.content }));
  } else {
    conversation = await Conversation.create({
      organizationId,
      userId: user._id,
      title: makeTitle(message),
      messageCount: 0,
      lastMessageAt: new Date(),
    });
  }

  const userMessage = await Message.create({
    organizationId,
    conversationId: conversation._id,
    role: 'user',
    content: message,
  });

  let reply;
  if (agentRunner) {
    reply = await agentRunner({
      organizationId,
      organization,
      user,
      question: message,
      history,
      documentType,
    });
  } else {
    const rag = await answerQuestionFromDocuments(organizationId, message, { documentType });
    reply = {
      content: rag.answer,
      citations: rag.citations || [],
      toolActivity: [
        {
          toolName: 'search_financial_documents',
          status: 'success',
          args: { query: message, documentType: documentType || 'all' },
          summary: `Retrieved ${rag.chunks?.length || 0} chunk(s) via ${rag.retrievalMode}`,
          durationMs: 0,
        },
      ],
      meta: {
        retrievalMode: rag.retrievalMode,
        hasSufficientEvidence: rag.hasSufficientEvidence,
        modelUsed: rag.modelUsed || null,
      },
    };
  }

  const assistantMessage = await Message.create({
    organizationId,
    conversationId: conversation._id,
    role: 'assistant',
    content: reply.content,
    citations: reply.citations || [],
    toolActivity: reply.toolActivity || [],
    meta: reply.meta || {},
  });

  conversation.messageCount = (conversation.messageCount || 0) + 2;
  conversation.lastMessageAt = new Date();
  await conversation.save();

  return {
    conversation: {
      id: conversation._id.toString(),
      title: conversation.title,
      messageCount: conversation.messageCount,
      lastMessageAt: conversation.lastMessageAt,
    },
    userMessage: {
      id: userMessage._id.toString(),
      role: 'user',
      content: userMessage.content,
      createdAt: userMessage.createdAt,
    },
    assistantMessage: {
      id: assistantMessage._id.toString(),
      role: 'assistant',
      content: assistantMessage.content,
      citations: assistantMessage.citations,
      toolActivity: assistantMessage.toolActivity,
      meta: assistantMessage.meta,
      createdAt: assistantMessage.createdAt,
    },
  };
};
