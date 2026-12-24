import mongoose from 'mongoose';
import { AI_CONVERSATION_SCRIPT_IDS } from '../services/aiConversationScripts.js';

const contextTurnSchema = new mongoose.Schema({
  role: { type: String, enum: ['user', 'assistant'], required: true },
  content: { type: String, required: true, maxlength: 768 },
}, { _id: false });

const messageSchema = new mongoose.Schema({
  role: { type: String, enum: ['user', 'assistant'], required: true },
  content: { type: String, required: true, maxlength: 1200 },
  scripted: { type: Boolean, default: false },
  mode: { type: String, enum: ['ai', 'rule_based', 'clarification'], default: undefined },
  title: { type: String, maxlength: 120 },
  summary: { type: String, maxlength: 500 },
  points: { type: [{ type: String, maxlength: 240 }], default: undefined },
  facts: { type: [{ type: mongoose.Schema.Types.Mixed }], default: undefined },
  assumptions: { type: [{ type: String, maxlength: 300 }], default: undefined },
  clarification: { type: String, maxlength: 240 },
  fallbackReason: { type: String, maxlength: 80 },
  createdAt: { type: Date, required: true },
}, { _id: false, strict: true });

const moneyGuideConversationSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  scriptId: { type: String, enum: AI_CONVERSATION_SCRIPT_IDS, required: true },
  title: { type: String, required: true, trim: true, maxlength: 60 },
  messages: { type: [messageSchema], default: [] },
  messageCount: { type: Number, default: 0, min: 0, max: 40 },
  sizeBytes: { type: Number, default: 0, min: 0, max: 32768 },
  turnCount: { type: Number, default: 0, min: 0, max: 10 },
  scriptTurnIndex: { type: Number, default: 0, min: 0, max: 2 },
  contextHistory: { type: [contextTurnSchema], default: [] },
  lastIntent: { type: mongoose.Schema.Types.Mixed, default: null },
  expiresAt: { type: Date, default: undefined },
}, { timestamps: true, versionKey: false, collection: 'moneyGuideConversations' });

moneyGuideConversationSchema.index({ userId: 1, updatedAt: -1, _id: -1 });
moneyGuideConversationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0, sparse: true });

export default mongoose.models.MoneyGuideConversation || mongoose.model('MoneyGuideConversation', moneyGuideConversationSchema);
