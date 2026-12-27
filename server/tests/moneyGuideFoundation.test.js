import { loginTestUser } from './authTestSession.js';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import app from '../src/app.js';
import Category from '../src/models/Category.js';
import Transaction from '../src/models/Transaction.js';
import User from '../src/models/User.js';
import { calculateMoneyGuideMetrics, planBudget, assessPurchase, planSavings, addPaise } from '../src/services/moneyGuideCalculations.js';
import { getAiEntitlement, utcAiQuotaWindow, createAiQuotaService } from '../src/services/aiEntitlementService.js';

const now = new Date('2024-04-15T12:00:00.000Z');
const totals = (income = 0, expense = 0, incomeCount = 0, expenseCount = 0) => [
  ...(incomeCount ? [{ _id: 'income', totalPaise: income, count: incomeCount }] : []),
  ...(expenseCount ? [{ _id: 'expense', totalPaise: expense, count: expenseCount }] : []),
];
function metricsFor(data, at = now) { return calculateMoneyGuideMetrics(data, at); }

describe('money guide paise calculations and edge cases', () => {
  it('keeps empty data explicitly unavailable instead of inventing personal facts', () => {
    const metrics = metricsFor({});
    expect(metrics.hasRecordedData).toBe(false);
    expect(metrics.recordedThroughToday.availableNowPaise).toBe(0);
    expect(metrics.history.averageMonthlySurplusPaise).toBeNull();
    expect(planBudget(metrics, 5000).status).toBe('insufficient_data');
    expect(assessPurchase(metrics, 100).status).toBe('insufficient_data');
    expect(planSavings(metrics, 10000, 5).status).toBe('insufficient_data');
  });

  it('subtracts upcoming expenses, excludes future income, and preserves negative balances', () => {
    const metrics = metricsFor({ asOfToday: totals(10000, 14000, 1, 1),
      upcomingExpenses: [{ _id: new mongoose.Types.ObjectId(), totalPaise: 3000, count: 1 }],
      history: [] });
    expect(metrics.recordedThroughToday.availableNowPaise).toBe(-4000);
    expect(metrics.availableAfterUpcomingPaise).toBe(-7000);
    expect(assessPurchase(metrics, 100).status).toBe('outside_recorded_estimate');
  });

  it('projects a partial month with integer ceiling arithmetic and detects overspending', () => {
    const metrics = metricsFor({ currentMonth: totals(0, 1001, 0, 1) }, new Date('2024-02-15T12:00:00Z'));
    const plan = planBudget(metrics, 1000);
    expect(metrics.period.monthDays).toBe(29);
    expect(plan.status).toBe('over_budget');
    expect(plan.remainingPaise).toBe(-1);
    expect(plan.projectedMonthEndPaise).toBe(Math.ceil(1001 * 29 / 15));
  });

  it('rounds savings requirements up and flags targets above recent recorded pace', () => {
    const at = new Date('2024-04-15T12:00:00Z');
    const history = [
      { _id: { month: '2024-01', type: 'income' }, totalPaise: 12000, count: 1 },
      { _id: { month: '2024-01', type: 'expense' }, totalPaise: 5000, count: 1 },
      { _id: { month: '2024-02', type: 'expense' }, totalPaise: 8000, count: 1 },
      { _id: { month: '2024-03', type: 'income' }, totalPaise: 10000, count: 1 },
      { _id: { month: '2024-03', type: 'expense' }, totalPaise: 2000, count: 1 },
    ];
    const metrics = metricsFor({ history }, at);
    const savings = planSavings(metrics, 10000, 3);
    expect(savings.requiredMonthlyPaise).toBe(3334);
    expect(metrics.history.averageMonthlySurplusPaise).toBe(2333);
    expect(savings.status).toBe('above_recent_recorded_pace');
    expect(() => planSavings(metrics, 10000, 0)).toThrow('1 to 120');
  });

  it('rejects arithmetic that would leave safe integer paise bounds', () => {
    expect(() => addPaise(Number.MAX_SAFE_INTEGER, 1)).toThrow('safe integer');
  });
});

describe('AI entitlement and atomic quota interface', () => {
  it('resolves free and active Pro limits and UTC day boundaries without mutation', () => {
    const free = getAiEntitlement({ isPro: false }, now);
    const pro = getAiEntitlement({ isPro: true, proExpiresAt: new Date('2024-04-16T00:00:00Z') }, now);
    const expired = getAiEntitlement({ isPro: true, proExpiresAt: now }, now);
    expect(free).toMatchObject({ plan: 'free', dailyAiResponseLimit: 2, advancedGuidance: false, quotaConnected: false });
    expect(pro).toMatchObject({ plan: 'pro', dailyAiResponseLimit: 5, advancedGuidance: true });
    expect(expired.plan).toBe('free');
    expect(utcAiQuotaWindow(now)).toEqual({ start: new Date('2024-04-15T00:00:00Z'), end: new Date('2024-04-16T00:00:00Z') });
  });

  it('requires an atomic injected reservation store and never creates its own usage records', async () => {
    let used = 0;
    const service = createAiQuotaService({ reserveResponse: async ({ limit }) => {
      if (used >= limit) return { allowed: false, used };
      used += 1;
      return { allowed: true, used };
    } }, { findUser: async () => ({ isPro: false }) });
    expect((await service.reserve('test-user', 'request-0001', now)).remaining).toBe(1);
    expect((await service.reserve('test-user', 'request-0002', now)).remaining).toBe(0);
    expect((await service.reserve('test-user', 'request-0003', now)).allowed).toBe(false);
    expect(() => createAiQuotaService({})).toThrow('atomic reserveResponse');
  });
});

const testDb = new URL(process.env.MONGO_URI || 'mongodb://127.0.0.1:27028/rupeeflow_test?replicaSet=paymentTest');
const connectedToTest = process.env.NODE_ENV === 'test' && testDb.pathname === '/rupeeflow_test';
describe.skipIf(!connectedToTest)('authenticated money guide API with isolated transactions', () => {
  let first, second, firstId, secondId, csrf;
  let ownedCategory;
  const transactionIds = [];
  const userIds = [];
  const day = date => new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 12));
  const today = day(new Date());
  const currentStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
  const previousDay = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 1, Math.min(today.getUTCDate(), 28), 12));
  const tomorrow = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + 2, 12));

  async function register(email) {
    const agent = request.agent(app);
    const token = (await agent.get('/api/auth/csrf-token').expect(200)).body.data.csrfToken;
    const response = await agent.post('/api/auth/register').set('X-CSRF-Token', token).send({
      name: 'Guide Test', email, password: 'TestOnly123', confirmPassword: 'TestOnly123',
    }).expect(201);
    userIds.push(response.body.data.user.id);
    await loginTestUser(agent, email, 'TestOnly123', token);
    return { agent, id: response.body.data.user.id };
  }
  async function currentCsrf(agent) { return (await agent.get('/api/auth/csrf-token').expect(200)).body.data.csrfToken; }
  async function call(agent, body, status = 200) {
    const token = await currentCsrf(agent);
    return agent.post('/api/money-guide/guidance').set('X-CSRF-Token', token).send(body).expect(status);
  }

  beforeAll(async () => {
    await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
    if (mongoose.connection.name !== 'rupeeflow_test') throw new Error('Refusing non-isolated money guide test database');
    const firstAccount = await register('money-guide-' + new mongoose.Types.ObjectId() + '@example.test');
    const secondAccount = await register('money-guide-other-' + new mongoose.Types.ObjectId() + '@example.test');
    first = firstAccount.agent; firstId = firstAccount.id;
    second = secondAccount.agent; secondId = secondAccount.id;
    csrf = await currentCsrf(first);
    await User.updateOne({ _id: firstId }, { $set: { isPro: true, proExpiresAt: new Date(Date.now() + 86400000) } });
    ownedCategory = await Category.create({ name: 'Guide owned category', slug: 'guide-' + new mongoose.Types.ObjectId(),
      type: 'expense', isDefault: false, userId: firstId });
    const otherCategory = await Category.create({ name: 'Other private category', slug: 'guide-other-' + new mongoose.Types.ObjectId(),
      type: 'expense', isDefault: false, userId: secondId });
    const docs = await Transaction.create([
      { userId: firstId, categoryId: ownedCategory._id, type: 'income', amountPaise: 10000, date: currentStart },
      { userId: firstId, categoryId: ownedCategory._id, type: 'expense', amountPaise: 12000, date: currentStart },
      { userId: firstId, categoryId: ownedCategory._id, type: 'expense', amountPaise: 50000, date: currentStart, deletedAt: new Date() },
      { userId: firstId, categoryId: ownedCategory._id, type: 'expense', amountPaise: 8000, date: tomorrow },
      { userId: firstId, categoryId: ownedCategory._id, type: 'income', amountPaise: 30000, date: tomorrow },
      { userId: firstId, categoryId: ownedCategory._id, type: 'income', amountPaise: 5000, date: previousDay },
      { userId: firstId, categoryId: ownedCategory._id, type: 'expense', amountPaise: 3000, date: previousDay },
      { userId: secondId, categoryId: otherCategory._id, type: 'expense', amountPaise: 70000, date: currentStart, title: 'PRIVATE OTHER USER' },
    ]);
    transactionIds.push(...docs.map(doc => doc._id));
  });

  afterAll(async () => {
    if (transactionIds.length) await Transaction.deleteMany({ _id: { $in: transactionIds } });
    if (ownedCategory) await Category.deleteMany({ userId: { $in: userIds } });
    if (userIds.length) await User.deleteMany({ _id: { $in: userIds } });
    await mongoose.disconnect();
  });

  it('requires authentication, CSRF and strict valid tool inputs', async () => {
    await request(app).post('/api/money-guide/guidance').send({ tool: 'monthlyReview' }).expect(401);
    await first.post('/api/money-guide/guidance').send({ tool: 'monthlyReview' }).expect(403);
    await call(first, { tool: 'purchaseAssistant', amount: '0' }, 400);
    await call(first, { tool: 'savingsPlanner', amount: '5.00', months: 121 }, 400);
    await call(first, { tool: 'monthlyReview', userId: String(secondId) }, 400);
  });

  it('returns read-only owner-scoped guidance for the six tools with facts and assumptions labeled', async () => {
    const before = await Transaction.countDocuments({ _id: { $in: transactionIds } });
    const spending = await call(first, { tool: 'spendingInsights' });
    expect(spending.headers['cache-control']).toContain('no-store');
    expect(spending.body.data).toMatchObject({ mode: 'rule_based', tool: 'spendingInsights', aiConnected: false,
      entitlement: { plan: 'pro', dailyAiResponseLimit: 5 } });
    expect(spending.body.data.metrics.currentMonth.expensesPaise).toBe(12000);
    expect(spending.body.data.metrics.upcoming.expensesPaise).toBe(8000);
    expect(spending.body.data.metrics.recordedThroughToday.incomePaise).toBe(15000);
    expect(JSON.stringify(spending.body)).not.toContain('PRIVATE OTHER USER');
    expect(JSON.stringify(spending.body)).not.toContain('Other private category');
    await Transaction.updateOne({ _id: transactionIds[1], userId: firstId }, { $set: { amountPaise: 11000 } });
    const corrected = await call(first, { tool: 'monthlyReview' });
    expect(corrected.body.data.metrics.currentMonth.expensesPaise).toBe(11000);

    const budget = await call(first, { tool: 'budgetPlanner', amount: '100.00' });
    expect(budget.body.data.summary).toContain('already above');
    expect(budget.body.data.recommendations).toEqual(expect.arrayContaining([
      expect.stringContaining('Review the remaining planned expenses'),
    ]));
    const purchase = await call(first, { tool: 'purchaseAssistant', amount: '1.00' });
    expect(purchase.body.data.summary).toContain('above the');
    const compared = await call(first, { tool: 'purchaseAssistant', amount: '100.00', comparisonAmount: '50.00' });
    expect(compared.body.data.facts.find(item => item.key === 'purchaseComparison').value)
      .toMatchObject({ primaryPurchasePaise: 10000, alternativePurchasePaise: 5000, differencePaise: 5000 });
    const savings = await call(first, { tool: 'savingsPlanner', amount: '100.00', months: 3 });
    expect(savings.body.data.summary).toContain('per month');
    const review = await call(first, { tool: 'monthlyReview' });
    expect(review.body.data.summary).toContain('recorded remainder');
    expect(review.body.data.recommendations).toEqual(expect.arrayContaining([
      expect.stringContaining('Review categories'),
    ]));
    const ask = await call(first, { tool: 'askAi', question: 'How much money is left this month?' });
    expect(ask.body.data).toMatchObject({ aiConnected: false, mode: 'rule_based', resolvedTool: 'monthlyReview', intent: 'monthlyRemaining' });
    expect(ask.body.data.summary).toContain('recorded remainder');
    expect(ask.body.data.recommendations.length).toBeGreaterThan(0);
    expect(JSON.stringify(ask.body)).not.toContain('How much money is left this month?');
    expect(await Transaction.countDocuments({ _id: { $in: transactionIds } })).toBe(before);
  });

  it('returns a savings estimate when recent recorded average is unavailable', async () => {
    const emptyAccount = await register('money-guide-empty-' + new mongoose.Types.ObjectId() + '@example.test');
    const savings = await call(emptyAccount.agent, { tool: 'savingsPlanner', amount: '12000', months: 6 });
    expect(savings.body.data).toMatchObject({ mode: 'rule_based', tool: 'savingsPlanner', title: 'Savings pace check' });
    expect(savings.body.data.summary).toContain('There is not enough recent recorded data');
    expect(savings.body.data.facts.find(item => item.key === 'savingsPlan').value.averageMonthlySurplusPaise).toBeNull();
  });

  it('isolates a second account and uses Free entitlements without leaking records', async () => {
    const response = await call(second, { tool: 'monthlyReview' });
    expect(response.body.data.entitlement).toMatchObject({ plan: 'free', dailyAiResponseLimit: 2 });
    expect(response.body.data.metrics.currentMonth.expensesPaise).toBe(70000);
    expect(response.body.data.summary).not.toContain('Guide owned category');
  });

  it('routes purchase questions safely and asks for clarification on missing or malformed amounts', async () => {
    const purchase = await call(first, { tool: 'askAi', question: 'Can I afford a laptop for ₹1,50,000?' });
    expect(purchase.body.data).toMatchObject({ mode: 'rule_based', resolvedTool: 'purchaseAssistant',
      intent: 'purchaseAssistant', intentLabel: 'Purchase affordability' });
    expect(purchase.body.data.facts.find(item => item.key === 'purchaseCalculation').value)
      .toMatchObject({ purchasePaise: 15000000, upcomingExpensesPaise: 8000, currentMonthSpentPaise: 11000,
        availableAfterUpcomingPaise: -7000, purchaseShareTenthsPercent: null });
    expect(JSON.stringify(purchase.body)).not.toContain('Can I afford a laptop');

    const missing = await call(first, { tool: 'askAi', question: 'Can I afford this laptop?' });
    expect(missing.body.data).toMatchObject({ mode: 'clarification', reason: 'missing_amount' });
    expect(missing.body.data.clarifyingQuestion).toContain('purchase price');
    expect(missing.body.data.metrics).toBeNull();

    const malformed = await call(first, { tool: 'askAi', question: 'Can I afford it for ₹1,2,000?' });
    expect(malformed.body.data).toMatchObject({ mode: 'clarification', reason: 'invalid_amount' });
  });
});



