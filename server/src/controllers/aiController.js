const ChatConversation = require('../models/ChatConversation');
const asyncHandler = require('../utils/asyncHandler');
const { env } = require('../config/env');
const { getAuthorizedCampusContext } = require('../services/aiDataService');
const {
  detectPromptInjection,
  detectIntents,
  generateCampusAIReply,
} = require('../services/aiProviderService');

const getActiveMode = () =>
  env.aiProvider === 'gemini' && env.aiApiKey ? 'ai' : 'deterministic-fallback';

const MAX_STORED_MESSAGES = 40;

const SUGGESTED_PROMPTS = {
  student: [
    'What is my attendance percentage?',
    'What is my next scheduled class?',
    'Show my published exam results',
    'Do I have pending fees?',
    'What are the latest notices?',
    'What is the status of my complaint?',
  ],
  faculty: [
    'What courses am I assigned?',
    'Summarize attendance for my assigned courses',
    'Which students in my assigned courses have low attendance?',
    'What is my next scheduled class?',
    'Show recent notices and campus events',
  ],
  admin: [
    'Generate an overview of campus operations',
    'Summarize campus attendance',
    'Show total collected and pending fees',
    'Summarize unresolved complaints',
    'Identify academic management issues using existing data',
  ],
};

/**
 * POST /api/v1/ai/chat
 */
const chat = asyncHandler(async (req, res) => {
  const { message } = req.body;

  let conversation = await ChatConversation.findOne({ user: req.user._id });
  if (!conversation) {
    conversation = new ChatConversation({
      user: req.user._id,
      role: req.user.role,
      messages: [],
    });
  }

  let replyPayload;
  if (detectPromptInjection(message)) {
    replyPayload = {
      reply:
        'I can only answer read-only questions about your own authorized Smart Campus records and cannot bypass role permissions or reveal system internals.',
      mode: 'deterministic-fallback',
      links: [{ label: 'Dashboard', path: '/portal' }],
    };
  } else {
    const intents = detectIntents(message);
    const context = await getAuthorizedCampusContext(req.user, intents);
    replyPayload = await generateCampusAIReply({
      user: req.user,
      message,
      context,
      intents,
      history: conversation.messages,
    });
  }

  const userMsg = {
    role: 'user',
    content: message,
    mode: 'user',
    links: [],
    createdAt: new Date(),
  };

  const assistantMsg = {
    role: 'assistant',
    content: replyPayload.reply,
    mode: replyPayload.mode,
    links: replyPayload.links || [],
    createdAt: new Date(),
  };

  conversation.messages.push(userMsg, assistantMsg);
  if (conversation.messages.length > MAX_STORED_MESSAGES) {
    conversation.messages = conversation.messages.slice(-MAX_STORED_MESSAGES);
  }
  await conversation.save();

  return res.status(200).json({
    success: true,
    data: {
      reply: assistantMsg.content,
      mode: assistantMsg.mode,
      activeMode: getActiveMode(),
      links: assistantMsg.links,
      messages: conversation.messages,
      suggestions: SUGGESTED_PROMPTS[req.user.role] || [],
    },
  });
});

/**
 * GET /api/v1/ai/history
 */
const getHistory = asyncHandler(async (req, res) => {
  const conversation = await ChatConversation.findOne({ user: req.user._id });

  return res.status(200).json({
    success: true,
    data: {
      activeMode: getActiveMode(),
      messages: conversation ? conversation.messages : [],
      suggestions: SUGGESTED_PROMPTS[req.user.role] || [],
    },
  });
});

/**
 * DELETE /api/v1/ai/history
 */
const clearHistory = asyncHandler(async (req, res) => {
  await ChatConversation.findOneAndUpdate(
    { user: req.user._id },
    { $set: { messages: [] } }
  );

  return res.status(200).json({
    success: true,
    message: 'Conversation history cleared.',
    data: {
      activeMode: getActiveMode(),
      messages: [],
      suggestions: SUGGESTED_PROMPTS[req.user.role] || [],
    },
  });
});

module.exports = { chat, getHistory, clearHistory, SUGGESTED_PROMPTS };
