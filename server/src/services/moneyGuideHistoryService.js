import mongoose from 'mongoose';
import MoneyGuideConversation from '../models/MoneyGuideConversation.js';
import User from '../models/User.js';
import { AppError } from '../utils/AppError.js';

export const MONEY_GUIDE_HISTORY_LIMITS = Object.freeze({
  conversationsPerUser: 40,
  storageBytesPerUser: 1024 * 1024,
  messagesPerConversation: 40,
  bytesPerConversation: 32 * 1024,
  pageSize: 20,
});

const byteLength = value => Buffer.byteLength(JSON.stringify(value), 'utf8');
const ownerFilter = userId => ({ userId: new mongoose.Types.ObjectId(userId) });

function activeUserFilter(userId, now) {
  return { _id: userId,
    $or: [{ isDemoSession: { $ne: true } }, { demoExpiresAt: { $gt: now } }] };
}

function conversationDto(document, includeMessages = false) {
  const item = document.toObject ? document.toObject() : document;
  return {
    id: String(item._id), scriptId: item.scriptId, title: item.title,
    messageCount: item.messageCount, createdAt: item.createdAt, updatedAt: item.updatedAt,
    ...(includeMessages ? { messages: item.messages || [] } : {}),
  };
}

async function withTransaction(work) {
  const session = await mongoose.startSession();
  try {
    let value;
    await session.withTransaction(async () => { value = await work(session); });
    return value;
  } finally {
    await session.endSession();
  }
}

export function createMoneyGuideHistoryService({ clock = () => new Date() } = {}) {
  return {
    async create(userId, { scriptId, title }) {
      const now = clock();
      return withTransaction(async session => {
        const user = await User.findOneAndUpdate({ ...activeUserFilter(userId, now),
          $expr: { $lt: [{ $ifNull: ['$moneyGuideConversationCount', 0] }, MONEY_GUIDE_HISTORY_LIMITS.conversationsPerUser] },
        }, { $inc: { moneyGuideConversationCount: 1 } }, { returnDocument: 'after', session })
          .select('_id isDemoSession demoExpiresAt').lean();
        if (!user) {
          const exists = await User.exists({ _id: userId }).session(session);
          if (!exists) throw new AppError('Account not found', 404);
          throw new AppError('Conversation history limit reached. Delete an old chat to start another.', 409);
        }
        const [created] = await MoneyGuideConversation.create([{
          userId: user._id, scriptId, title,
          ...(user.isDemoSession ? { expiresAt: user.demoExpiresAt } : {}),
        }], { session });
        return conversationDto(created);
      });
    },

    async list(userId, { before, limit }) {
      const query = ownerFilter(userId);
      if (before) query._id = { $lt: new mongoose.Types.ObjectId(before) };
      const rows = await MoneyGuideConversation.find(query)
        .select('_id scriptId title messageCount createdAt updatedAt')
        .sort({ _id: -1 }).limit(limit + 1).lean();
      const hasMore = rows.length > limit;
      const items = rows.slice(0, limit).map(row => conversationDto(row));
      return { items, nextCursor: hasMore ? String(rows[limit - 1]._id) : null };
    },

    async get(userId, conversationId) {
      const document = await MoneyGuideConversation.findOne({ _id: conversationId, userId });
      if (!document) throw new AppError('Conversation not found', 404);
      return conversationDto(document, true);
    },

    async loadForResume(userId, conversationId) {
      const document = await MoneyGuideConversation.findOne({ _id: conversationId, userId });
      if (!document) throw new AppError('Conversation not found', 404);
      const item = conversationDto(document, true);
      return { ...item, turnCount: document.turnCount, scriptTurnIndex: document.scriptTurnIndex,
        contextHistory: document.contextHistory || [], lastIntent: document.lastIntent || null };
    },

    async appendTurn(userId, conversationId, { expectedTurnCount, userMessage, assistantMessage,
      contextHistory, scriptTurnIndex, lastIntent }) {
      const additions = [userMessage, assistantMessage];
      return withTransaction(async session => {
        const current = await MoneyGuideConversation.findOne({ _id: conversationId, userId,
          turnCount: expectedTurnCount }).select('sizeBytes contextHistory lastIntent').session(session).lean();
        if (!current) {
          const exists = await MoneyGuideConversation.exists({ _id: conversationId, userId }).session(session);
          if (!exists) throw new AppError('Conversation not found', 404);
          throw new AppError('This conversation changed. Reopen it to continue.', 409);
        }
        const oldContextBytes = byteLength({ contextHistory: current.contextHistory || [], lastIntent: current.lastIntent || null });
        const newContextBytes = byteLength({ contextHistory, lastIntent: lastIntent || null });
        const deltaBytes = byteLength(additions) + newContextBytes - oldContextBytes;
        if (current.sizeBytes + deltaBytes > MONEY_GUIDE_HISTORY_LIMITS.bytesPerConversation) {
          throw new AppError('This conversation reached its storage limit.', 413);
        }
        const userUpdated = await User.updateOne({ ...activeUserFilter(userId, clock()),
          $expr: { $and: [
            { $gte: [{ $add: [{ $ifNull: ['$moneyGuideConversationBytes', 0] }, deltaBytes] }, 0] },
            { $lte: [{ $add: [{ $ifNull: ['$moneyGuideConversationBytes', 0] }, deltaBytes] }, MONEY_GUIDE_HISTORY_LIMITS.storageBytesPerUser] },
          ] },
        }, { $inc: { moneyGuideConversationBytes: deltaBytes } }, { session });
        if (!userUpdated.modifiedCount) throw new AppError('Your Money Guide history storage limit has been reached.', 413);

        const updated = await MoneyGuideConversation.findOneAndUpdate({
          _id: conversationId, userId, turnCount: expectedTurnCount,
          messageCount: { $lte: MONEY_GUIDE_HISTORY_LIMITS.messagesPerConversation - 2 },
          sizeBytes: { $lte: MONEY_GUIDE_HISTORY_LIMITS.bytesPerConversation - deltaBytes },
        }, { $push: { messages: { $each: additions } },
          $set: { contextHistory, scriptTurnIndex, lastIntent },
          $inc: { messageCount: 2, sizeBytes: deltaBytes, turnCount: 1 },
        }, { returnDocument: 'after', runValidators: true, session });
        if (!updated) {
          const exists = await MoneyGuideConversation.exists({ _id: conversationId, userId }).session(session);
          if (!exists) throw new AppError('Conversation not found', 404);
          throw new AppError('This conversation changed or reached its storage limit. Reopen it to continue.', 409);
        }
        return updated;
      });
    },

    async deleteOne(userId, conversationId) {
      return withTransaction(async session => {
        const deleted = await MoneyGuideConversation.findOneAndDelete({ _id: conversationId, userId }, { session });
        if (!deleted) throw new AppError('Conversation not found', 404);
        await User.updateOne({ _id: userId }, { $inc: {
          moneyGuideConversationCount: -1, moneyGuideConversationBytes: -deleted.sizeBytes,
        } }, { session });
        return { id: String(deleted._id) };
      });
    },

    async deleteAll(userId) {
      return withTransaction(async session => {
        const rows = await MoneyGuideConversation.find(ownerFilter(userId)).select('_id sizeBytes').session(session).lean();
        if (!rows.length) return { deletedCount: 0 };
        const ids = rows.map(row => row._id);
        const result = await MoneyGuideConversation.deleteMany({ userId, _id: { $in: ids } }, { session });
        await User.updateOne({ _id: userId }, { $inc: {
          moneyGuideConversationCount: -result.deletedCount,
          moneyGuideConversationBytes: -rows.reduce((sum, row) => sum + row.sizeBytes, 0),
        } }, { session });
        return { deletedCount: result.deletedCount };
      });
    },
  };
}

export default createMoneyGuideHistoryService();
