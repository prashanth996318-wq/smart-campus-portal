const mongoose = require('mongoose');

const quickLinkSchema = new mongoose.Schema(
  {
    label: { type: String, trim: true, maxlength: 60, required: true },
    path: { type: String, trim: true, maxlength: 120, required: true },
  },
  { _id: false }
);

const chatMessageSchema = new mongoose.Schema(
  {
    role: {
      type: String,
      enum: ['user', 'assistant'],
      required: true,
    },
    content: {
      type: String,
      required: true,
      trim: true,
      maxlength: [4000, 'Message cannot exceed 4000 characters'],
    },
    mode: {
      type: String,
      enum: ['ai', 'deterministic-fallback', 'user'],
      default: 'user',
    },
    links: {
      type: [quickLinkSchema],
      default: [],
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: true }
);

const chatConversationSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    role: {
      type: String,
      enum: ['admin', 'faculty', 'student'],
      required: true,
    },
    messages: {
      type: [chatMessageSchema],
      default: [],
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

chatConversationSchema.index({ updatedAt: -1 });

const ChatConversation = mongoose.model('ChatConversation', chatConversationSchema);

module.exports = ChatConversation;
