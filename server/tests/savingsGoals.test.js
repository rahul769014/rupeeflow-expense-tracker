import { loginTestUser } from './authTestSession.js';
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import app from '../src/app.js';
import Budget from '../src/models/Budget.js';
import SavingsGoal from '../src/models/SavingsGoal.js';
import SavingsGoalContribution from '../src/models/SavingsGoalContribution.js';
import Transaction from '../src/models/Transaction.js';
import User from '../src/models/User.js';
import { getDashboardSummary } from '../src/services/dashboardService.js';
import { getSpendingReport } from '../src/services/spendingReportService.js';

const configured = process.env.NODE_ENV === 'test' && process.env.MONGO_URI ? new URL(process.env.MONGO_URI) : null;
const isolated = configured && configured.hostname === '127.0.0.1' && configured.port === '27028' &&
  process.env.PAYMENT_TEST_DB_PATH && process.env.PAYMENT_TEST_MONGO_URI === process.env.MONGO_URI;
if (isolated) configured.pathname = '/rupeeflow_savings_goals_test';

describe.skipIf(!isolated)('Savings Goals API on guarded isolated MongoDB', () => {
  let owner, free, secondPro, demo, ownerId, freeId, secondProId, demoId;
  let ownerCsrf, freeCsrf, secondCsrf, demoCsrf;
  const owners = [];

  async function register(label) {
    const agent = request.agent(app);
    const csrf = (await agent.get('/api/auth/csrf-token').expect(200)).body.data.csrfToken;
    const email = `savings-goal-${label}-${new mongoose.Types.ObjectId()}@example.test`;
    const response = await agent.post('/api/auth/register').set('X-CSRF-Token', csrf)
      .send({ name: 'Savings Goal Test', email, password: 'Synthetic123', confirmPassword: 'Synthetic123' }).expect(201);
    const id = response.body.data.user.id;
    owners.push(new mongoose.Types.ObjectId(id));
    const login = await loginTestUser(agent, email, 'Synthetic123', csrf);
    return { agent, id, csrf: login.body.data.csrfToken };
  }

  async function activatePro(id, expiry = new Date(Date.now() + 86400000)) {
    await User.updateOne({ _id: id }, { $set: { isPro: true, proUpgradedAt: new Date(), proExpiresAt: expiry } });
  }

  const goalPayload = (title = 'Emergency fund', targetAmount = '100.00') => ({ title, targetAmount, targetDate: '2025-01-01' });
  const postGoal = (agent, csrf, body = goalPayload()) => agent.post('/api/savings-goals').set('X-CSRF-Token', csrf).send(body);
  const postContribution = (agent, csrf, goalId, key, body) => agent.post(`/api/savings-goals/${goalId}/contributions`)
    .set('X-CSRF-Token', csrf).set('Idempotency-Key', key).send(body);

  beforeAll(async () => {
    await mongoose.connect(configured.toString());
    if (mongoose.connection.name !== 'rupeeflow_savings_goals_test' || !process.env.PAYMENT_TEST_DB_PATH) {
      throw new Error('Guarded isolated MongoDB required');
    }
    await Promise.all([SavingsGoal.init(), SavingsGoalContribution.init()]);
    owner = await register('owner'); free = await register('free'); secondPro = await register('second-pro'); demo = await register('demo');
    ownerId = owner.id; freeId = free.id; secondProId = secondPro.id; demoId = demo.id;
    await activatePro(ownerId); await activatePro(secondProId); await activatePro(demoId);
    await User.updateOne({ _id: demoId }, { $set: { isDemoSession: true, demoExpiresAt: new Date(Date.now() + 86400000) } });
    ownerCsrf = (await owner.agent.get('/api/auth/csrf-token').expect(200)).body.data.csrfToken;
    freeCsrf = (await free.agent.get('/api/auth/csrf-token').expect(200)).body.data.csrfToken;
    secondCsrf = (await secondPro.agent.get('/api/auth/csrf-token').expect(200)).body.data.csrfToken;
    demoCsrf = (await demo.agent.get('/api/auth/csrf-token').expect(200)).body.data.csrfToken;
  });

  afterAll(async () => {
    if (mongoose.connection.name === 'rupeeflow_savings_goals_test' && owners.length) {
      await Promise.all([
        SavingsGoalContribution.deleteMany({ userId: { $in: owners } }),
        SavingsGoal.deleteMany({ userId: { $in: owners } }),
        Transaction.deleteMany({ userId: { $in: owners } }),
        Budget.deleteMany({ userId: { $in: owners } }),
        User.deleteMany({ _id: { $in: owners } }),
      ]);
    }
    await mongoose.disconnect();
  });

  it('enforces auth, active Pro, demo restrictions, CSRF, ownership and expiry retention', async () => {
    await request(app).get('/api/savings-goals').expect(401);
    await free.agent.get('/api/savings-goals').expect(403);
    await free.agent.post('/api/savings-goals').set('X-CSRF-Token', freeCsrf).send(goalPayload()).expect(403);
    await owner.agent.post('/api/savings-goals').send(goalPayload()).expect(403);
    const demoWrite = await demo.agent.post('/api/savings-goals').set('X-CSRF-Token', demoCsrf).send(goalPayload()).expect(403);
    expect(demoWrite.body.message).toMatch(/demo accounts cannot modify savings goals/i);

    const created = await postGoal(owner.agent, ownerCsrf).expect(201);
    const id = created.body.data.goal.id;
    await secondPro.agent.get('/api/savings-goals').expect(200);
    await secondPro.agent.patch(`/api/savings-goals/${id}`).set('X-CSRF-Token', secondCsrf)
      .send({ title: 'Cross owner', revision: 0 }).expect(404);
    const contribution = await postContribution(owner.agent, ownerCsrf, id, crypto.randomUUID(), { amount: '1.00' }).expect(201);
    await secondPro.agent.patch(`/api/savings-goals/${id}/contributions/${contribution.body.data.contribution.id}`)
      .set('X-CSRF-Token', secondCsrf).send({ amount: '2.00', revision: 0 }).expect(404);
    const expired = new Date(Date.now() - 1000);
    await activatePro(ownerId, expired);
    await owner.agent.get('/api/savings-goals').expect(403);
    expect(await SavingsGoal.exists({ _id: id, userId: ownerId })).toBeTruthy();
    await activatePro(ownerId);
    expect((await owner.agent.get('/api/savings-goals').expect(200)).body.data.items).toHaveLength(1);
  });

  it('validates strict goal fields, dates and integer-paise amounts; edits without changing contributions', async () => {
    await postGoal(owner.agent, ownerCsrf, { ...goalPayload(), targetAmount: '0' }).expect(400);
    await postGoal(owner.agent, ownerCsrf, { ...goalPayload(), targetAmount: '1.999' }).expect(400);
    await postGoal(owner.agent, ownerCsrf, { ...goalPayload(), targetDate: '2025-02-30' }).expect(400);
    await postGoal(owner.agent, ownerCsrf, { ...goalPayload(), userId: ownerId }).expect(400);
    const created = await postGoal(owner.agent, ownerCsrf, { title: '  Laptop  ', targetAmount: '12345.67', targetDate: null }).expect(201);
    expect(created.body.data.goal).toMatchObject({ title: 'Laptop', targetPaise: 1234567, contributedPaise: 0,
      remainingPaise: 1234567, progressPercent: 0, completed: false, targetDate: null });
    const goalId = created.body.data.goal.id;
    await owner.agent.patch(`/api/savings-goals/${goalId}`).set('X-CSRF-Token', ownerCsrf)
      .send({ revision: 0 }).expect(400);
    const key = crypto.randomUUID();
    const contribution = await postContribution(owner.agent, ownerCsrf, goalId, key,
      { amount: '123.45', note: 'First deposit' }).expect(201);
    expect(contribution.body.data).toMatchObject({ contribution: { amountPaise: 12345, note: 'First deposit', revision: 0 },
      goal: { contributedPaise: 12345, remainingPaise: 1222222, completed: false } });
    const corrected = await owner.agent.patch(`/api/savings-goals/${goalId}/contributions/${contribution.body.data.contribution.id}`)
      .set('X-CSRF-Token', ownerCsrf).send({ amount: '200.00', revision: 0 }).expect(200);
    expect(corrected.body.data.goal.contributedPaise).toBe(20000);
    const retried = await postContribution(owner.agent, ownerCsrf, goalId, key, { amount: '123.45', note: 'First deposit' }).expect(200);
    expect(retried.body.data.contribution).toMatchObject({ id: contribution.body.data.contribution.id, amountPaise: 20000 });
    const clearedNote = await owner.agent.patch(`/api/savings-goals/${goalId}/contributions/${contribution.body.data.contribution.id}`)
      .set('X-CSRF-Token', ownerCsrf).send({ note: '', revision: 1 }).expect(200);
    expect(clearedNote.body.data.contribution.note).toBeNull();
    await owner.agent.patch(`/api/savings-goals/${goalId}`).set('X-CSRF-Token', ownerCsrf)
      .send({ title: 'Stale title', revision: 0 }).expect(409);
    await owner.agent.patch(`/api/savings-goals/${goalId}/contributions/${contribution.body.data.contribution.id}`)
      .set('X-CSRF-Token', ownerCsrf).send({ amount: '250.00', revision: 0 }).expect(409);
  });

  it('defaults contribution date to UTC today, rejects future dates, and derives completion and over-target progress', async () => {
    const created = await postGoal(owner.agent, ownerCsrf, goalPayload('Travel', '100.00')).expect(201);
    const goalId = created.body.data.goal.id;
    const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    await postContribution(owner.agent, ownerCsrf, goalId, crypto.randomUUID(), { amount: '1.00', contributionDate: tomorrow }).expect(400);
    const today = new Date().toISOString().slice(0, 10);
    const added = await postContribution(owner.agent, ownerCsrf, goalId, crypto.randomUUID(), { amount: '150.01' }).expect(201);
    expect(added.body.data.contribution.contributionDate).toBe(today);
    expect(added.body.data.goal).toMatchObject({ contributedPaise: 15001, remainingPaise: -5001,
      overTargetPaise: 5001, progressPercent: 100, completed: true });
    const lowered = await owner.agent.patch(`/api/savings-goals/${goalId}`).set('X-CSRF-Token', ownerCsrf)
      .send({ targetAmount: '200.00', revision: added.body.data.goal.revision }).expect(200);
    expect(lowered.body.data.goal.completed).toBe(false);
    expect(lowered.body.data.goal.remainingPaise).toBe(4999);

    const pastGoal = await postGoal(owner.agent, ownerCsrf, goalPayload('Past contribution')).expect(201);
    const past = await postContribution(owner.agent, ownerCsrf, pastGoal.body.data.goal.id, crypto.randomUUID(),
      { amount: '2.50', contributionDate: '2020-01-01' }).expect(201);
    expect(past.body.data.contribution.contributionDate).toBe('2020-01-01');
  });

  it('makes contribution requests idempotent, including concurrent duplicates and key reuse conflicts', async () => {
    const now = new Date();
    const categoryId = new mongoose.Types.ObjectId();
    const periodStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    await Transaction.create({ userId: ownerId, type: 'expense', title: 'Synthetic ledger baseline', amountPaise: 4321,
      categoryId, date: now, deletedAt: null });
    const baselineBudget = await Budget.create({ userId: ownerId, categoryId, periodStart, limitPaise: 100000 });
    const month = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
    const dashboardBefore = await getDashboardSummary(ownerId, { month, recentLimit: 5 });
    const reportBefore = await getSpendingReport(ownerId, { period: 'month', year: now.getUTCFullYear(), month: now.getUTCMonth() + 1 }, now);
    const created = await postGoal(owner.agent, ownerCsrf, goalPayload('Phone', '500.00')).expect(201);
    const goalId = created.body.data.goal.id;
    const key = crypto.randomUUID();
    const body = { amount: '25.50', note: 'Monthly set aside' };
    const responses = await Promise.all([
      postContribution(owner.agent, ownerCsrf, goalId, key, body),
      postContribution(owner.agent, ownerCsrf, goalId, key, body),
    ]);
    expect(responses.map(row => row.status).sort()).toEqual([200, 201]);
    expect(responses[0].body.data.contribution).not.toHaveProperty('idempotencyKey');
    expect(responses[0].body.data.contribution).not.toHaveProperty('idempotencyPayloadHash');
    expect(new Set(responses.map(row => row.body.data.contribution.id)).size).toBe(1);
    expect(await SavingsGoalContribution.countDocuments({ userId: ownerId, goalId })).toBe(1);
    await postContribution(owner.agent, ownerCsrf, goalId, key, { amount: '26.00' }).expect(409);
    await owner.agent.get(`/api/savings-goals/${goalId}/contributions`).expect(200).then(response => {
      expect(response.body.data.items).toHaveLength(1);
    });
    await postContribution(owner.agent, ownerCsrf, goalId, 'not-a-uuid', body).expect(400);
    await owner.agent.delete(`/api/savings-goals/${goalId}/contributions/${responses[0].body.data.contribution.id}`)
      .set('X-CSRF-Token', ownerCsrf).send({ revision: 0 }).expect(200);
    await postContribution(owner.agent, ownerCsrf, goalId, key, body).expect(409);
    expect(await SavingsGoalContribution.countDocuments({ userId: ownerId, goalId })).toBe(0);
    const dashboardAfter = await getDashboardSummary(ownerId, { month, recentLimit: 5 });
    const reportAfter = await getSpendingReport(ownerId, { period: 'month', year: now.getUTCFullYear(), month: now.getUTCMonth() + 1 }, now);
    expect(dashboardAfter.overall).toEqual(dashboardBefore.overall);
    expect(dashboardAfter.monthlySummary).toEqual(dashboardBefore.monthlySummary);
    expect(reportAfter.current).toEqual(reportBefore.current);
    expect(await Budget.findOne({ _id: baselineBudget._id, userId: ownerId }).lean()).toMatchObject({ limitPaise: 100000 });
    expect(await Transaction.findOne({ userId: ownerId, title: 'Synthetic ledger baseline' }).select('amountPaise type deletedAt').lean())
      .toMatchObject({ amountPaise: 4321, type: 'expense', deletedAt: null });
  });

  it('atomically limits concurrent goal creation to 20 and contribution records to 500', async () => {
    await SavingsGoalContribution.deleteMany({ userId: ownerId });
    await SavingsGoal.deleteMany({ userId: ownerId });
    const concurrent = await Promise.all(Array.from({ length: 24 }, (_, index) =>
      postGoal(owner.agent, ownerCsrf, goalPayload(`Concurrent ${index}`))));
    expect(concurrent.filter(row => row.status === 201)).toHaveLength(20);
    expect(concurrent.filter(row => row.status === 409)).toHaveLength(4);
    expect(await SavingsGoal.countDocuments({ userId: ownerId })).toBe(20);

    const goal = await SavingsGoal.findOne({ userId: ownerId }).lean();
    const now = new Date();
    await SavingsGoalContribution.insertMany(Array.from({ length: 500 }, (_, slot) => ({
      userId: ownerId, goalId: goal._id, slot, amountPaise: 1,
      contributionDate: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())),
      idempotencyKey: crypto.randomUUID(), idempotencyPayloadHash: 'a'.repeat(64), revision: 0,
    })));
    await postContribution(owner.agent, ownerCsrf, String(goal._id), crypto.randomUUID(), { amount: '1.00' }).expect(409);
    expect(await SavingsGoalContribution.countDocuments({ userId: ownerId, goalId: goal._id })).toBe(500);
    await SavingsGoalContribution.deleteMany({ userId: ownerId });
    await SavingsGoal.deleteMany({ userId: ownerId });
  });

  it('has the unique database indexes required for atomic limits, idempotency and owner-scoped history', async () => {
    const [goalIndexes, contributionIndexes] = await Promise.all([
      SavingsGoal.collection.indexes(), SavingsGoalContribution.collection.indexes(),
    ]);
    expect(goalIndexes.some(index => index.unique && index.key.userId === 1 && index.key.slot === 1)).toBe(true);
    expect(contributionIndexes.some(index => index.unique && index.key.userId === 1 && index.key.goalId === 1 && index.key.slot === 1)).toBe(true);
    expect(contributionIndexes.some(index => index.unique && index.key.userId === 1 && index.key.goalId === 1 && index.key.idempotencyKey === 1)).toBe(true);
    expect(contributionIndexes.some(index => index.key.userId === 1 && index.key.goalId === 1 && index.key._id === -1)).toBe(true);
  });

  it('deletes goals and contributions atomically and does not change transactions or budgets', async () => {
    const created = await postGoal(owner.agent, ownerCsrf, goalPayload('Camera')).expect(201);
    const goalId = created.body.data.goal.id;
    const contribution = await postContribution(owner.agent, ownerCsrf, goalId, crypto.randomUUID(), { amount: '10.00' }).expect(201);
    const transactionCount = await Transaction.countDocuments({ userId: ownerId });
    const budgetCount = await Budget.countDocuments({ userId: ownerId });
    await owner.agent.delete(`/api/savings-goals/${goalId}`).set('X-CSRF-Token', ownerCsrf)
      .send({ revision: 0 }).expect(409);
    await owner.agent.delete(`/api/savings-goals/${goalId}`).set('X-CSRF-Token', ownerCsrf)
      .send({ revision: contribution.body.data.goal.revision }).expect(200);
    expect(await SavingsGoal.exists({ _id: goalId, userId: ownerId })).toBeFalsy();
    expect(await SavingsGoalContribution.countDocuments({ userId: ownerId, goalId })).toBe(0);
    expect(await Transaction.countDocuments({ userId: ownerId })).toBe(transactionCount);
    expect(await Budget.countDocuments({ userId: ownerId })).toBe(budgetCount);
    await owner.agent.get(`/api/savings-goals/${goalId}/contributions`).expect(404);
  });
});
