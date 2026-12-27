import { loginTestUser } from './authTestSession.js';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import app from '../src/app.js';
import Category from '../src/models/Category.js';
import Transaction from '../src/models/Transaction.js';
import User from '../src/models/User.js';
import {
  buildSpendingComparisonMatch, getSpendingComparison, getSpendingPdfExportData, resolveSpendingComparisonPeriods,
} from '../src/services/spendingReportService.js';

const day = value => new Date(`${value}T00:00:00.000Z`);
const customQuery = {
  period: 'custom', startDate: '2024-03-01', endDate: '2024-03-31',
  compareStartDate: '2024-01-30', compareEndDate: '2024-02-29',
};

describe('advanced spending comparison periods', () => {
  it('reuses fair UTC partial month/year cutoffs and clamps leap dates', () => {
    const month = resolveSpendingComparisonPeriods({ period: 'month', year: 2024, month: 3 }, day('2024-03-31'));
    expect(month.current.effectiveCutoff.toISOString()).toBe('2024-04-01T00:00:00.000Z');
    expect(month.comparison.effectiveCutoff.toISOString()).toBe('2024-03-01T00:00:00.000Z');
    expect(month.current.incomplete).toBe(true);
    const year = resolveSpendingComparisonPeriods({ period: 'year', year: 2024 }, new Date('2024-02-29T12:00:00Z'));
    expect(year.current.effectiveCutoff.toISOString()).toBe('2024-03-01T00:00:00.000Z');
    expect(year.comparison.effectiveCutoff.toISOString()).toBe('2023-03-01T00:00:00.000Z');
    expect(() => resolveSpendingComparisonPeriods({ period: 'month', year: 2024, month: 4 }, day('2024-03-15'))).toThrow('Future');
  });

  it('requires custom ranges to be valid, equal-length, non-overlapping and at most 366 days', () => {
    const valid = resolveSpendingComparisonPeriods(customQuery, day('2024-04-01'));
    expect((valid.current.effectiveCutoff - valid.current.start) / 86400000).toBe(31);
    expect(() => resolveSpendingComparisonPeriods({ ...customQuery, compareEndDate: '2024-03-01' }, day('2024-04-01'))).toThrow('equal duration');
    expect(() => resolveSpendingComparisonPeriods({ ...customQuery, compareStartDate: '2024-03-15', compareEndDate: '2024-04-14' }, day('2024-04-20'))).toThrow('overlap');
    expect(() => resolveSpendingComparisonPeriods({ ...customQuery, startDate: '2022-01-01', endDate: '2023-01-02', compareStartDate: '2020-01-01', compareEndDate: '2021-01-01' }, day('2024-04-01'))).toThrow('366 days');
    expect(() => resolveSpendingComparisonPeriods({ ...customQuery, startDate: '2024-04-02', endDate: '2024-05-02',
      compareStartDate: '2024-03-01', compareEndDate: '2024-03-31' }, day('2024-04-01'))).toThrow('Future');
    expect(() => resolveSpendingComparisonPeriods({ ...customQuery, startDate: '2024-02-30' }, day('2024-04-01'))).toThrow('Invalid comparison date');
  });
});

const raw = process.env.NODE_ENV === 'test' && process.env.MONGO_URI ? new URL(process.env.MONGO_URI) : null;
const local = raw && ['127.0.0.1', 'localhost'].includes(raw.hostname);
if (local) raw.pathname = '/rupeeflow_comparisons_test';

describe.skipIf(!local)('Pro spending comparisons with isolated MongoDB', () => {
  let owner, other, free, expired, ownerAgent, otherAgent, freeAgent, expiredAgent;
  let expenseCategory, secondCategory, incomeCategory;
  const userIds = [];
  let currentExpenseId;

  async function register(prefix) {
    const agent = request.agent(app);
    const csrf = (await agent.get('/api/auth/csrf-token').expect(200)).body.data.csrfToken;
    const email = `${prefix}-${new mongoose.Types.ObjectId()}@example.test`;
    const response = await agent.post('/api/auth/register').set('X-CSRF-Token', csrf)
      .send({ name: 'Comparison Test', email, password: 'TestOnly123', confirmPassword: 'TestOnly123' }).expect(201);
    const id = response.body.data.user.id;
    userIds.push(new mongoose.Types.ObjectId(id));
    await loginTestUser(agent, email, 'TestOnly123', csrf);
    return { id, agent };
  }

  beforeAll(async () => {
    await mongoose.connect(raw.toString(), { autoIndex: false });
    if (mongoose.connection.name !== 'rupeeflow_comparisons_test') throw new Error('Isolated comparison database required');
    owner = await register('comparison-owner'); ownerAgent = owner.agent;
    other = await register('comparison-other'); otherAgent = other.agent;
    free = await register('comparison-free'); freeAgent = free.agent;
    expired = await register('comparison-expired'); expiredAgent = expired.agent;
    const active = { isPro: true, proUpgradedAt: new Date(), proExpiresAt: new Date(Date.now() + 86400000) };
    await User.updateOne({ _id: owner.id }, { $set: active });
    await User.updateOne({ _id: other.id }, { $set: active });
    await User.updateOne({ _id: expired.id }, { $set: { ...active, proExpiresAt: new Date(Date.now() - 86400000) } });

    expenseCategory = await Category.create({ name: 'Comparison food', slug: `comparison-food-${new mongoose.Types.ObjectId()}`, type: 'expense', isDefault: false, userId: owner.id });
    secondCategory = await Category.create({ name: 'Comparison travel', slug: `comparison-travel-${new mongoose.Types.ObjectId()}`, type: 'expense', isDefault: false, userId: owner.id });
    incomeCategory = await Category.create({ name: 'Comparison income', slug: `comparison-income-${new mongoose.Types.ObjectId()}`, type: 'income', isDefault: false, userId: owner.id });

    const unknownCategoryId = new mongoose.Types.ObjectId();
    const docs = await Transaction.create([
      { userId: owner.id, categoryId: incomeCategory._id, type: 'income', amountPaise: 100000, date: day('2024-03-15') },
      { userId: owner.id, categoryId: expenseCategory._id, type: 'expense', amountPaise: 30000, date: day('2024-03-15') },
      { userId: owner.id, categoryId: unknownCategoryId, type: 'expense', amountPaise: 5000, date: day('2024-03-15') },
      { userId: owner.id, categoryId: secondCategory._id, type: 'expense', amountPaise: 7000, date: day('2024-03-15'), deletedAt: day('2024-03-16') },
      { userId: owner.id, categoryId: incomeCategory._id, type: 'income', amountPaise: 80000, date: day('2024-02-15') },
      { userId: owner.id, categoryId: expenseCategory._id, type: 'expense', amountPaise: 20000, date: day('2024-02-15') },
      { userId: owner.id, categoryId: secondCategory._id, type: 'expense', amountPaise: 20000, date: day('2024-02-15') },
      { userId: owner.id, categoryId: expenseCategory._id, type: 'expense', amountPaise: 600000, date: day('2024-04-01') },
      { userId: other.id, categoryId: expenseCategory._id, type: 'expense', amountPaise: 900000, date: day('2024-03-15') },
    ]);
    currentExpenseId = docs[1]._id;
  });

  afterAll(async () => {
    if (mongoose.connection.name === 'rupeeflow_comparisons_test') {
      await Transaction.deleteMany({ userId: { $in: userIds } });
      await Category.deleteMany({ userId: { $in: userIds } });
      await User.deleteMany({ _id: { $in: userIds } });
    }
    await mongoose.disconnect();
  });

  it('computes exact paise totals, nullable percent changes and category fallback for Pro', async () => {
    const response = await ownerAgent.get('/api/reports/spending/compare')
      .query(customQuery).expect(200);
    expect(response.headers['cache-control']).toContain('no-store');
    expect(response.body.data.current).toMatchObject({
      incomePaise: 100000, expensesPaise: 35000, moneyLeftPaise: 65000, count: 3, savingsRate: 65,
    });
    expect(response.body.data.comparison).toMatchObject({
      incomePaise: 80000, expensesPaise: 40000, moneyLeftPaise: 40000, count: 3, savingsRate: 50,
    });
    expect(response.body.data.changes).toMatchObject({
      income: { differencePaise: 20000, percentChange: 25 },
      expenses: { differencePaise: -5000, percentChange: -12.5 },
      moneyLeft: { differencePaise: 25000 },
      savingsRate: { differencePercentagePoints: 15 },
    });
    expect(response.body.data.categories).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: 'Unknown category', currentExpensesPaise: 5000, comparisonExpensesPaise: 0, percentChange: null }),
      expect.objectContaining({ name: 'Comparison food', currentExpensesPaise: 30000, comparisonExpensesPaise: 20000, differencePaise: 10000, percentChange: 50 }),
    ]));
    expect(response.body.data.insights.length).toBeLessThanOrEqual(3);
    expect(response.body.data.periods).toMatchObject({ mode: 'custom', timezone: 'UTC' });
  });

  it('returns a bounded identity-free monthly PDF data payload with an optional custom comparison', async () => {
    const query = {
      period: 'month', year: '2024', month: '3', comparison: 'custom',
      startDate: customQuery.startDate, endDate: customQuery.endDate,
      compareStartDate: customQuery.compareStartDate, compareEndDate: customQuery.compareEndDate,
    };
    const response = await ownerAgent.get('/api/reports/spending/pdf-data').query(query).expect(200);
    expect(response.headers['cache-control']).toContain('no-store');
    expect(response.body.data).toMatchObject({
      timezone: 'UTC',
      report: { period: { period: 'month', year: 2024, month: 3, timezone: 'UTC' },
        current: { incomePaise: 100000, expensesPaise: 35000, moneyLeftPaise: 65000 },
        categories: expect.arrayContaining([
          { name: 'Comparison food', totalPaise: 30000, count: 1, share: expect.any(Number) },
          { name: 'Unknown category', totalPaise: 5000, count: 1, share: expect.any(Number) },
        ]) },
      comparison: { periods: { mode: 'custom', timezone: 'UTC' },
        current: { incomePaise: 100000, expensesPaise: 35000, moneyLeftPaise: 65000 },
        comparison: { incomePaise: 80000, expensesPaise: 40000, moneyLeftPaise: 40000 },
        changes: { income: { differencePaise: 20000 }, expenses: { differencePaise: -5000 },
          savingsRate: { differencePercentagePoints: 15 } } },
    });
    const serialized = JSON.stringify(response.body.data);
    expect(serialized).not.toContain(owner.id);
    expect(serialized).not.toContain('comparison-owner-');
    expect(serialized).not.toMatch(/"(?:email|userId|categoryId|transactionId|title|note)"/i);
    expect(response.body.data.report.categories[0]).not.toHaveProperty('categoryId');
    expect(response.body.data.comparison.categories[0]).not.toHaveProperty('categoryId');
    expect(response.body.data).not.toHaveProperty('transactions');
  });

  it('enforces active Pro, strict period validation, and request-owner isolation for PDF data', async () => {
    await request(app).get('/api/reports/spending/pdf-data?period=month&year=2024&month=3').expect(401);
    await freeAgent.get('/api/reports/spending/pdf-data?period=month&year=2024&month=3').expect(403);
    await expiredAgent.get('/api/reports/spending/pdf-data?period=month&year=2024&month=3').expect(403);

    const other = await otherAgent.get('/api/reports/spending/pdf-data')
      .query({ period: 'month', year: '2024', month: '3' }).expect(200);
    expect(other.body.data.report.current).toMatchObject({ incomePaise: 0, expensesPaise: 900000, count: 1 });

    await ownerAgent.get('/api/reports/spending/pdf-data').query({ period: 'month', year: '2024' }).expect(400);
    await ownerAgent.get('/api/reports/spending/pdf-data').query({ period: 'year', year: '2024', month: '3' }).expect(400);
    await ownerAgent.get('/api/reports/spending/pdf-data').query({ period: 'month', year: '2024', month: '3', extra: 'no' }).expect(400);
    await ownerAgent.get('/api/reports/spending/pdf-data').query({ period: 'month', year: '9998', month: '3' }).expect(400);
    await ownerAgent.get('/api/reports/spending/pdf-data').query({ period: 'month', year: '2024', month: '3',
      comparison: 'custom', startDate: '2024-03-01' }).expect(400);
    await ownerAgent.get('/api/reports/spending/pdf-data').query({ period: 'month', year: '2024', month: '3',
      startDate: '2024-03-01' }).expect(400);
  });

  it('reuses the previous-period comparison service for monthly and yearly PDF exports', async () => {
    const month = await ownerAgent.get('/api/reports/spending/pdf-data')
      .query({ period: 'month', year: '2024', month: '3', comparison: 'previous' }).expect(200);
    expect(month.body.data.comparison).toMatchObject({
      periods: { mode: 'month', timezone: 'UTC', current: { startUtc: '2024-03-01T00:00:00.000Z' } },
      current: { incomePaise: 100000, expensesPaise: 35000 },
      comparison: { incomePaise: 80000, expensesPaise: 40000 },
    });
    const year = await ownerAgent.get('/api/reports/spending/pdf-data')
      .query({ period: 'year', year: '2024', comparison: 'none' }).expect(200);
    expect(year.body.data.report.trend).toHaveLength(12);
    expect(year.body.data).not.toHaveProperty('comparison');
  });

  it('enforces authentication, active Pro membership, strict queries and owner isolation', async () => {
    await request(app).get('/api/reports/spending/compare').query(customQuery).expect(401);
    await freeAgent.get('/api/reports/spending/compare').query(customQuery).expect(403);
    await expiredAgent.get('/api/reports/spending/compare').query(customQuery).expect(403);
    const otherResponse = await otherAgent.get('/api/reports/spending/compare').query(customQuery).expect(200);
    expect(otherResponse.body.data.current).toMatchObject({ incomePaise: 0, expensesPaise: 900000, count: 1 });
    await ownerAgent.get('/api/reports/spending/compare').query({ ...customQuery, extra: 'no' }).expect(400);
    await ownerAgent.get('/api/reports/spending/compare').query({ ...customQuery, endDate: '2024-04-02' }).expect(400);
    await ownerAgent.get('/api/reports/spending/compare').query({ ...customQuery, compareEndDate: '2024-03-01' }).expect(400);
    await ownerAgent.get('/api/reports/spending/compare').query({ period: 'month', year: '2024', month: '13' }).expect(400);
  });

  it('reflects correction, deletion and restoration once and excludes future-day transactions', async () => {
    await Transaction.updateOne({ _id: currentExpenseId, userId: owner.id }, { $set: { amountPaise: 35000 } });
    expect((await getSpendingComparison(owner.id, customQuery)).current.expensesPaise).toBe(40000);
    await Transaction.updateOne({ _id: currentExpenseId, userId: owner.id }, { $set: { deletedAt: new Date() } });
    expect((await getSpendingComparison(owner.id, customQuery)).current.expensesPaise).toBe(5000);
    await Transaction.updateOne({ _id: currentExpenseId, userId: owner.id }, { $set: { deletedAt: null } });
    expect((await getSpendingComparison(owner.id, customQuery)).current.expensesPaise).toBe(40000);

    await Transaction.create({ userId: owner.id, categoryId: expenseCategory._id, type: 'expense', amountPaise: 999999, date: day('2024-03-16') });
    const month = await getSpendingComparison(owner.id, { period: 'month', year: 2024, month: 3 }, new Date('2024-03-15T12:00:00Z'));
    expect(month.current.expensesPaise).toBe(40000);
    expect(month.periods.current.effectiveCutoffUtc).toBe('2024-03-16T00:00:00.000Z');
  });

  it('keeps the bounded two-window query on the existing owner/date index', async () => {
    await Transaction.collection.createIndex({ userId: 1, date: -1, _id: -1 });
    await Transaction.insertMany(Array.from({ length: 1200 }, (_, index) => ({
      userId: owner.id, categoryId: expenseCategory._id, type: 'expense', amountPaise: 100,
      date: day(index % 2 ? '2024-03-20' : '2024-02-20'),
    })));
    const periods = resolveSpendingComparisonPeriods(customQuery);
    const match = buildSpendingComparisonMatch(owner.id, periods);
    const explain = await Transaction.aggregate([{ $match: match }]).explain('executionStats');
    expect(JSON.stringify(explain)).toContain('IXSCAN');
    const started = performance.now();
    const result = await getSpendingComparison(owner.id, customQuery);
    expect(performance.now() - started).toBeLessThan(10000);
    expect(result.current.count).toBeGreaterThanOrEqual(600);
    expect(result.comparison.count).toBeGreaterThanOrEqual(600);
  });

  it('rejects PDF export data that exceeds the category response bound', async () => {
    const ids = Array.from({ length: 101 }, () => new mongoose.Types.ObjectId());
    try {
      await Transaction.insertMany(ids.map(categoryId => ({ userId: owner.id, categoryId,
        type: 'expense', amountPaise: 1, date: day('2024-03-15') })));
      await ownerAgent.get('/api/reports/spending/pdf-data')
        .query({ period: 'month', year: '2024', month: '3' }).expect(413);
    } finally {
      await Transaction.deleteMany({ userId: owner.id, categoryId: { $in: ids } });
    }
  });
});
