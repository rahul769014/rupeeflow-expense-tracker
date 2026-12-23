import mongoose from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import User from '../src/models/User.js';
import MoneyGuideConversation from '../src/models/MoneyGuideConversation.js';
import { createMoneyGuideHistoryService, MONEY_GUIDE_HISTORY_LIMITS } from '../src/services/moneyGuideHistoryService.js';

const testDb = new URL(process.env.MONGO_URI || 'mongodb://127.0.0.1:27028/rupeeflow_test?replicaSet=paymentTest');
const isolated = process.env.NODE_ENV === 'test' && testDb.pathname === '/rupeeflow_test';

describe.skipIf(!isolated)('persistent Money Guide conversation history on isolated replica set', () => {
  let owner;
  let other;
  let demo;
  const ids = [];
  const history = createMoneyGuideHistoryService();

  async function makeUser(prefix, isDemoSession = false) {
    const id = new mongoose.Types.ObjectId();
    const user = await User.create({ _id: id, name: 'Synthetic history test', email: `${prefix}-${id}@example.test`,
      passwordHash: 'synthetic-test-only', ...(isDemoSession ? { isDemoSession: true,
        demoExpiresAt: new Date(Date.now() + 60_000) } : {}) });
    ids.push(user._id); return user;
  }

  beforeAll(async () => {
    await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
    if (mongoose.connection.name !== 'rupeeflow_test') throw new Error('Refusing non-isolated history test database');
    await MoneyGuideConversation.createIndexes();
    owner = await makeUser('history-owner'); other = await makeUser('history-other'); demo = await makeUser('history-demo', true);
  });

  afterAll(async () => {
    await MoneyGuideConversation.deleteMany({ userId: { $in: ids } });
    await User.deleteMany({ _id: { $in: ids } });
    await mongoose.disconnect();
  });

  it('persists across service instances, paginates and only reopens for its owner', async () => {
    const first = await history.create(owner.id, { scriptId: 'purchase-decisions', title: 'Purchase decision' });
    await history.appendTurn(owner.id, first.id, { expectedTurnCount: 0,
      userMessage: { role: 'user', content: 'Fictional purchase question', createdAt: new Date() },
      assistantMessage: { role: 'assistant', content: 'Review the remaining amount.', mode: 'rule_based',
        points: ['Review the remaining amount.'], createdAt: new Date() },
      contextHistory: [{ role: 'user', content: 'Canonical purchase scenario' }], scriptTurnIndex: 1 });
    const restartedService = createMoneyGuideHistoryService();
    expect(await restartedService.loadForResume(owner.id, first.id)).toMatchObject({
      id: first.id, turnCount: 1, scriptTurnIndex: 1,
      messages: [{ content: 'Fictional purchase question' }, { content: 'Review the remaining amount.' }],
    });
    await expect(restartedService.loadForResume(other.id, first.id)).rejects.toMatchObject({ statusCode: 404 });
    await restartedService.create(owner.id, { scriptId: 'savings-planning', title: 'Savings plan' });
    const page = await restartedService.list(owner.id, { limit: 1 });
    expect(page.items[0].title).toBe('Savings plan');
    expect(page.nextCursor).toBeTruthy();
    const nextPage = await restartedService.list(owner.id, { limit: 1, before: page.nextCursor });
    expect(nextPage.items[0].title).toBe('Purchase decision');
    expect(nextPage.nextCursor).toBeNull();
  });

  it('deletes one or all conversations permanently and releases per-user counters', async () => {
    const first = await history.create(owner.id, { scriptId: 'expense-reduction', title: 'Spending habits' });
    const before = await User.findById(owner.id).select('+moneyGuideConversationCount +moneyGuideConversationBytes').lean();
    await history.deleteOne(owner.id, first.id);
    await expect(history.loadForResume(owner.id, first.id)).rejects.toMatchObject({ statusCode: 404 });
    const remaining = await history.deleteAll(owner.id);
    expect(remaining.deletedCount).toBe(2);
    const after = await User.findById(owner.id).select('+moneyGuideConversationCount +moneyGuideConversationBytes').lean();
    expect(after.moneyGuideConversationCount).toBe(0);
    expect(after.moneyGuideConversationBytes).toBe(0);
    expect(before.moneyGuideConversationCount).toBe(3);
  });

  it('ties temporary demo history expiry to the demo account expiry', async () => {
    const created = await history.create(demo.id, { scriptId: 'student-monthly-review', title: 'Monthly review' });
    const persisted = await MoneyGuideConversation.findById(created.id).lean();
    expect(persisted.expiresAt.getTime()).toBe(demo.demoExpiresAt.getTime());
  });

  it('enforces conversation-count and per-user byte limits without partial writes', async () => {
    await User.updateOne({ _id: other._id }, { $set: { moneyGuideConversationCount: MONEY_GUIDE_HISTORY_LIMITS.conversationsPerUser } });
    await expect(history.create(other.id, { scriptId: 'expense-reduction', title: 'Spending habits' }))
      .rejects.toMatchObject({ statusCode: 409 });
    await User.updateOne({ _id: other._id }, { $set: { moneyGuideConversationCount: 0 } });

    const conversation = await history.create(other.id, { scriptId: 'expense-reduction', title: 'Spending habits' });
    await User.updateOne({ _id: other._id }, { $set: { moneyGuideConversationBytes: MONEY_GUIDE_HISTORY_LIMITS.storageBytesPerUser } });
    await expect(history.appendTurn(other.id, conversation.id, { expectedTurnCount: 0,
      userMessage: { role: 'user', content: 'Question', createdAt: new Date() },
      assistantMessage: { role: 'assistant', content: 'Answer', mode: 'rule_based', createdAt: new Date() },
      contextHistory: [], scriptTurnIndex: 0, lastIntent: null })).rejects.toMatchObject({ statusCode: 413 });
    expect((await history.loadForResume(other.id, conversation.id)).turnCount).toBe(0);
    await history.deleteOne(other.id, conversation.id);
    await User.updateOne({ _id: other._id }, { $set: { moneyGuideConversationBytes: 0 } });
  });
});
