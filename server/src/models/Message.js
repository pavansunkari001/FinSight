import mongoose from 'mongoose';

const citationSchema = new mongoose.Schema(
  {
    documentId: { type: String, required: true },
    documentName: { type: String, required: true },
    documentType: { type: String, default: 'other' },
    pageNumber: { type: Number, required: true },
    relevanceScore: { type: Number, default: 0 },
    excerpt: { type: String, default: '' },
  },
  { _id: false }
);

const toolActivitySchema = new mongoose.Schema(
  {
    toolName: { type: String, required: true },
    status: { type: String, enum: ['success', 'error'], default: 'success' },
    args: { type: mongoose.Schema.Types.Mixed, default: {} },
    summary: { type: String, default: '' },
    durationMs: { type: Number, default: 0 },
  },
  { _id: false }
);

const messageSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },
    conversationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Conversation',
      required: true,
      index: true,
    },
    role: {
      type: String,
      enum: ['user', 'assistant'],
      required: true,
    },
    content: {
      type: String,
      required: true,
    },
    citations: {
      type: [citationSchema],
      default: [],
    },
    toolActivity: {
      type: [toolActivitySchema],
      default: [],
    },
    meta: {
      retrievalMode: { type: String, default: null },
      hasSufficientEvidence: { type: Boolean, default: null },
      modelUsed: { type: String, default: null },
    },
  },
  {
    timestamps: true,
    versionKey: false,
    collection: 'messages',
  }
);

messageSchema.index({ organizationId: 1, conversationId: 1, createdAt: 1 });

export const Message = mongoose.model('Message', messageSchema);
export default Message;
