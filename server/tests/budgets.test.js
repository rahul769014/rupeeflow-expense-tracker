import { loginTestUser } from './authTestSession.js';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import app from '../src/app.js';
import Budget from '../src/models/Budget.js';
import Category from '../src/models/Category.js';
import Transaction from '../src/models/Transaction.js';
import User from '../src/models/User.js';
import { listBudgets } from '../src/services/budgetService.js';

const configured = process.env.NODE_ENV === 'test' && process.env.MONGO_URI ? new URL(process.env.MONGO_URI) : null;
const isolated = configured && configured.hostname === '127.0.0.1' && configured.port === '27028' &&
  process.env.PAYMENT_TEST_DB_PATH && process.env.PAYMENT_TEST_MONGO_URI === process.env.MONGO_URI;
if (isolated) configured.pathname = '/rupeeflow_budgets_test';

const monthDate = (year, month, day) => `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

describe.skipIf(!isolated)('category budgets with isolated MongoDB', () => {
  let ownerAgent, freeAgent, secondProAgent, ownerId, freeId, secondProId;
  let expenseCategory, calculationCategory, incomeCategory, ownerCsrf, freeCsrf, secondProCsrf;
  let year, month, budgetId;

  async function register(agent, label) {
    const csrf = (await agent.get('/api/auth/csrf-token').expect(200)).body.data.csrfToken;
    const email = `budgets-${label}-${new mongoose.Types.ObjectId()}@example.test`;
    const response = await agent.post('/api/auth/register').set('X-CSRF-Token', csrf)
      .send({ name: 'Budget Test', email, password: 'Synthetic123', confirmPassword: 'Synthetic123' }).expect(201);
    await loginTestUser(agent, email, 'Synthetic123', csrf);
    return response.body.data.user.id;
  }

  async function makePro(userId, expiresAt = new Date(Date.now() + 86400000)) {
    await User.updateOne({ _id: userId }, { $set: { isPro: true, proUpgradedAt: new Date(), proExpiresAt: expiresAt } });
  }

  function addExpense(agent, categoryId, amount, date) {
    return agent.post('/api/transactions').set('X-CSRF-Token', ownerCsrf)
      .send({ type: 'expense', amount, categoryId: String(categoryId), date, title: 'Synthetic budget test' });
  }

  function budgetList(agent, y = year, m = month) {
    return agent.get(`/api/budgets?year=${y}&month=${m}`);
  }

  beforeAll(async () => {
    await mongoose.connect(configured.toString());
    if (mongoose.connection.name !== 'rupeeflow_budgets_test' || !process.env.PAYMENT_TEST_DB_PATH) {
      throw new Error('Guarded isolated MongoDB required');
    }
    ownerAgent = request.agent(app);
    freeAgent = request.agent(app);
    secondProAgent = request.agent(app);
    ownerId = await register(ownerAgent, 'owner');
    freeId = await register(freeAgent, 'free');
    secondProId = await register(secondProAgent, 'other-pro');
    await makePro(ownerId);
    await makePro(secondProId);
    ownerCsrf = (await ownerAgent.get('/api/auth/csrf-token').expect(200)).body.data.csrfToken;
    freeCsrf = (await freeAgent.get('/api/auth/csrf-token').expect(200)).body.data.csrfToken;
    secondProCsrf = (await secondProAgent.get('/api/auth/csrf-token').expect(200)).body.data.csrfToken;
    year = new Date().getUTCFullYear();
    month = new Date().getUTCMonth() + 1;
    expenseCategory = await Category.create({ name: 'Budget test expense', slug: `budget-exp-${new mongoose.Types.ObjectId()}`,
      type: 'expense', isDefault: false, userId: ownerId });
    calculationCategory = await Category.create({ name: 'Budget calculation expense', slug: `budget-calc-${new mongoose.Types.ObjectId()}`,
      type: 'expense', isDefault: false, userId: ownerId });
    incomeCategory = await Category.create({ name: 'Budget test income', slug: `budget-inc-${new mongoose.Types.ObjectId()}`,
      type: 'income', isDefault: false, userId: ownerId });
  });

  afterAll(async () => {
    const owners = [ownerId, freeId, secondProId].filter(Boolean);
    if (mongoose.connection.name === 'rupeeflow_budgets_test' && owners.length) {
      await Promise.all([
        Transaction.deleteMany({ userId: { $in: owners } }),
        Budget.deleteMany({ userId: { $in: owners } }),
        Category.deleteMany({ userId: { $in: owners } }),
        User.deleteMany({ _id: { $in: owners } }),
      ]);
    }
    await mongoose.disconnect();
  });

  it('requires an active Pro membership, auth, and CSRF for mutations', async () => {
    await request(app).get(`/api/budgets?year=${year}&month=${month}`).expect(401);
    await budgetList(freeAgent).expect(403);
    const body = { categoryId: String(expenseCategory._id), year, month, limitAmount: '100.00' };
    await ownerAgent.post('/api/budgets').send(body).expect(403);
    const created = await ownerAgent.post('/api/budgets').set('X-CSRF-Token', ownerCsrf).send(body).expect(201);
    budgetId = created.body.data.budget.id;
    const expired = new Date(Date.now() - 1);
    await makePro(ownerId, expired);
    await budgetList(ownerAgent).expect(403);
    expect(await Budget.countDocuments({ userId: ownerId })).toBe(1);
    await makePro(ownerId);
    expect((await budgetList(ownerAgent).expect(200)).body.data.budgets).toHaveLength(1);
    await freeAgent.post('/api/budgets').set('X-CSRF-Token', freeCsrf).send(body).expect(403);
  });

  it('validates periods, category type, amount, duplicate and resource ownership', async () => {
    const body = { categoryId: String(expenseCategory._id), year, month, limitAmount: '100.00' };
    const duplicate = await ownerAgent.post('/api/budgets').set('X-CSRF-Token', ownerCsrf).send(body).expect(409);
    expect(duplicate.body.message).toMatch(/already exists/i);
    await ownerAgent.post('/api/budgets').set('X-CSRF-Token', ownerCsrf)
      .send({ ...body, limitAmount: '0' }).expect(400);
    await ownerAgent.post('/api/budgets').set('X-CSRF-Token', ownerCsrf)
      .send({ ...body, categoryId: String(incomeCategory._id) }).expect(400);
    const futureMonth = month === 12 ? 1 : month + 1;
    const futureYear = month === 12 ? year + 1 : year;
    await ownerAgent.post('/api/budgets').set('X-CSRF-Token', ownerCsrf)
      .send({ ...body, month: futureMonth, year: futureYear }).expect(400);
    await ownerAgent.get(`/api/budgets?year=${year}&month=${month}&userId=${ownerId}`).expect(400);
    await secondProAgent.patch(`/api/budgets/${budgetId}`).set('X-CSRF-Token', secondProCsrf)
      .send({ limitAmount: '200.00' }).expect(404);

    const changed = await ownerAgent.patch(`/api/budgets/${budgetId}`).set('X-CSRF-Token', ownerCsrf)
      .send({ limitAmount: '150.00' }).expect(200);
    expect(changed.body.data.budget.limitPaise).toBe(15000);
    const retainedTransaction = await addExpense(ownerAgent, expenseCategory._id, '5.00', monthDate(year, month, 1)).expect(201);
    await ownerAgent.delete(`/api/budgets/${budgetId}`).set('X-CSRF-Token', ownerCsrf).expect(200);
    expect(await Transaction.exists({ _id: retainedTransaction.body.data.transaction.id, userId: ownerId })).toBeTruthy();

    const previous = new Date(Date.UTC(year, month - 2, 1));
    const concurrentPayload = { categoryId: String(calculationCategory._id), year: previous.getUTCFullYear(),
      month: previous.getUTCMonth() + 1, limitAmount: '75.00' };
    const concurrentCreates = await Promise.all([
      ownerAgent.post('/api/budgets').set('X-CSRF-Token', ownerCsrf).send(concurrentPayload),
      ownerAgent.post('/api/budgets').set('X-CSRF-Token', ownerCsrf).send(concurrentPayload),
    ]);
    expect(concurrentCreates.map(response => response.status).sort()).toEqual([201, 409]);
  });

  it('returns live paise totals and exact 80%, 100%, over-budget and transaction lifecycle changes', async () => {
    const start = monthDate(year, month, 1);
    const first = await addExpense(ownerAgent, calculationCategory._id, '79.99', start).expect(201);
    const second = await addExpense(ownerAgent, calculationCategory._id, '0.01', start).expect(201);
    const created = await ownerAgent.post('/api/budgets').set('X-CSRF-Token', ownerCsrf)
      .send({ categoryId: String(calculationCategory._id), year, month, limitAmount: '100.00' }).expect(201);
    budgetId = created.body.data.budget.id;
    expect(created.body.data.budget).toMatchObject({ limitPaise: 10000, spentPaise: 8000, warning: 'approaching_limit' });

    await ownerAgent.patch(`/api/transactions/${second.body.data.transaction.id}`).set('X-CSRF-Token', ownerCsrf)
      .send({ amount: '20.01', revision: second.body.data.transaction.revision }).expect(200);
    let budget = (await budgetList(ownerAgent).expect(200)).body.data.budgets.find(row => row.id === budgetId);
    expect(budget).toMatchObject({ spentPaise: 10000, remainingPaise: 0, percentage: 100, warning: 'limit_reached' });

    const extra = await addExpense(ownerAgent, calculationCategory._id, '0.01', start).expect(201);
    budget = (await budgetList(ownerAgent).expect(200)).body.data.budgets.find(row => row.id === budgetId);
    expect(budget).toMatchObject({ spentPaise: 10001, remainingPaise: -1, overBudgetPaise: 1, warning: 'over_budget' });

    await ownerAgent.delete(`/api/transactions/${extra.body.data.transaction.id}?revision=${extra.body.data.transaction.revision}`)
      .set('X-CSRF-Token', ownerCsrf).expect(200);
    expect((await budgetList(ownerAgent).expect(200)).body.data.budgets.find(row => row.id === budgetId).warning).toBe('limit_reached');
    await ownerAgent.post(`/api/transactions/${extra.body.data.transaction.id}/restore`)
      .set('X-CSRF-Token', ownerCsrf).send({ revision: extra.body.data.transaction.revision + 1 }).expect(200);
    budget = (await budgetList(ownerAgent).expect(200)).body.data.budgets.find(row => row.id === budgetId);
    expect(budget).toMatchObject({ spentPaise: 10001, warning: 'over_budget' });
    expect(first.body.data.transaction.amountPaise).toBe(7999);
  });

  it('supports past months, retains stored budgets across expiry, and excludes future-dated transactions', async () => {
    const past = new Date(Date.UTC(year, month - 2, 1));
    const pastYear = past.getUTCFullYear(), pastMonth = past.getUTCMonth() + 1;
    const pastBudget = await ownerAgent.post('/api/budgets').set('X-CSRF-Token', ownerCsrf)
      .send({ categoryId: String(expenseCategory._id), year: pastYear, month: pastMonth, limitAmount: '50.00' }).expect(201);
    const futureDay = 20;
    const simulatedNow = new Date(Date.UTC(year, month - 1, 15, 12));
    const futureTx = await Transaction.create({ userId: ownerId, categoryId: calculationCategory._id,
      type: 'expense', amountPaise: 5000, date: new Date(Date.UTC(year, month - 1, futureDay)) });
    const periodRows = await listBudgets(ownerId, { year, month }, simulatedNow);
    expect(periodRows.budgets.find(row => row.id === pastBudget.body.data.budget.id)).toBeUndefined();
    const current = periodRows.budgets.find(row => row.id === budgetId);
    expect(current.spentPaise).toBe(10001);
    await Transaction.deleteOne({ _id: futureTx._id, userId: ownerId });
    await makePro(ownerId, new Date(Date.now() - 1));
    await budgetList(ownerAgent, pastYear, pastMonth).expect(403);
    expect(await Budget.countDocuments({ _id: pastBudget.body.data.budget.id, userId: ownerId })).toBe(1);
    await makePro(ownerId);
    expect((await budgetList(ownerAgent, pastYear, pastMonth).expect(200)).body.data.budgets[0].limitPaise).toBe(5000);
  });

  it('uses the unique budget index and existing transaction category/date index for bounded aggregation', async () => {
    const budgetIndexes = Budget.schema.indexes();
    expect(budgetIndexes.some(([keys, options]) => options.unique && keys.userId === 1 && keys.periodStart === 1 && keys.categoryId === 1)).toBe(true);
    const transactionIndexes = await Transaction.collection.indexes();
    expect(transactionIndexes.some(index => index.key.userId === 1 && index.key.categoryId === 1 && index.key.date === -1)).toBe(true);
    const started = performance.now();
    const plan = await Transaction.aggregate([
      { $match: { userId: new mongoose.Types.ObjectId(ownerId), categoryId: calculationCategory._id,
        type: 'expense', deletedAt: null, date: { $gte: new Date(Date.UTC(year, month - 1, 1)), $lt: new Date(Date.UTC(year, month, 1)), $lte: new Date() } } },
      { $group: { _id: '$categoryId', spentPaise: { $sum: '$amountPaise' } } },
    ]).hint({ userId: 1, categoryId: 1, date: -1 }).explain('executionStats');
    expect(JSON.stringify(plan)).toContain('IXSCAN');
    expect(performance.now() - started).toBeLessThan(1000);
  });
});
