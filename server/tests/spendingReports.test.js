import { loginTestUser } from './authTestSession.js';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import app from '../src/app.js';
import Transaction from '../src/models/Transaction.js';
import Category from '../src/models/Category.js';
import User from '../src/models/User.js';
import { resolveReportPeriod, csvCell, getSpendingReport, exportSpendingCsv } from '../src/services/spendingReportService.js';

describe('UTC report periods', () => {
  const now = new Date('2024-03-15T12:00:00Z');
  it('aligns partial months and clamps short previous months', () => {
    const p = resolveReportPeriod({ period: 'month', year: 2024, month: 3 }, new Date('2024-03-31T12:00:00Z'));
    expect(p.cutoff.toISOString()).toBe('2024-04-01T00:00:00.000Z');
    expect(p.previousEnd.toISOString()).toBe('2024-03-01T00:00:00.000Z');
    expect(p.previousStart.toISOString()).toBe('2024-02-01T00:00:00.000Z');
  });
  it('handles full periods, leap days and future periods', () => {
    const p = resolveReportPeriod({ period: 'year', year: 2024 }, new Date('2024-02-29T15:00:00Z'));
    expect(p.previousEnd.toISOString()).toBe('2023-03-01T00:00:00.000Z');
    expect(resolveReportPeriod({ period: 'month', year: 2023, month: 12 }, now).incomplete).toBe(false);
    expect(() => resolveReportPeriod({ period: 'month', year: 2024, month: 4 }, now)).toThrow('Future');
    expect(() => resolveReportPeriod({ period: 'year', year: 2025 }, now)).toThrow('Future');
  });
  it('neutralizes formula prefixes and quotes CSV cells', () => {
    expect(csvCell('  =1+1')).toBe('"\'  =1+1"');
    expect(csvCell('a"b')).toBe('"a""b"');
    expect(csvCell('@SUM(1)')).toBe('"\'@SUM(1)"');
  });
});

const raw = process.env.NODE_ENV === 'test' && process.env.MONGO_URI ? new URL(process.env.MONGO_URI) : null;
const local = raw && ['127.0.0.1', 'localhost'].includes(raw.hostname);
if (local) raw.pathname = '/rupeeflow_reports_test';

describe.skipIf(!local)('spending reports with isolated MongoDB', () => {
  let owner, other, category, agent, csrf;
  const ids = [];
  beforeAll(async () => {
    await mongoose.connect(raw.toString());
    if (mongoose.connection.name !== 'rupeeflow_reports_test') throw new Error('Isolated database required');
    agent = request.agent(app);
    const token = (await agent.get('/api/auth/csrf-token').expect(200)).body.data.csrfToken;
    const email = 'reports-' + new mongoose.Types.ObjectId() + '@example.test';
    const response = await agent.post('/api/auth/register').set('X-CSRF-Token', token)
      .send({ name: 'Report Test', email, password: 'TestOnly123', confirmPassword: 'TestOnly123' }).expect(201);
    owner = response.body.data.user.id;
    await loginTestUser(agent, email, 'TestOnly123', token);
    other = new mongoose.Types.ObjectId();
    category = await Category.create({ name: 'Synthetic food', slug: 'reports-food-' + new mongoose.Types.ObjectId(), type: 'expense', isDefault: false, userId: owner });
    csrf = (await agent.get('/api/auth/csrf-token').expect(200)).body.data.csrfToken;
    const docs = await Transaction.create([
      { userId: owner, categoryId: category._id, type: 'income', amountPaise: 10001, date: '2024-02-10' },
      { userId: owner, categoryId: category._id, type: 'expense', amountPaise: 12002, date: '2024-02-12', title: '=1+1' },
      { userId: owner, categoryId: category._id, type: 'expense', amountPaise: 900, date: '2024-02-14', deletedAt: new Date() },
      { userId: owner, categoryId: category._id, type: 'income', amountPaise: 999999, date: '2024-02-10' },
      { userId: other, categoryId: category._id, type: 'expense', amountPaise: 777777, date: '2024-02-10' },
    ]);
    ids.push(...docs.map(d => d._id));
    await Transaction.updateOne({ _id: docs[3]._id }, { $set: { date: '2024-03-01' } });
  });
  afterAll(async () => {
    if (mongoose.connection.name === 'rupeeflow_reports_test') {
      await Transaction.deleteMany({ _id: { $in: ids } });
      if (category) await Category.deleteOne({ _id: category._id });
      if (owner) await User.deleteOne({ _id: owner });
    }
    await mongoose.disconnect();
  });
  it('scopes active totals, handles negative balances and exports safely', async () => {
    const q = { period: 'month', year: 2024, month: 2 };
    const r = await getSpendingReport(owner, q, new Date('2025-01-01'));
    expect(r.current).toMatchObject({ incomePaise: 10001, expensesPaise: 12002, moneyLeftPaise: -2001, count: 2 });
    expect(r.current.savingsRate).toBeLessThan(0);
    expect(r.breakdown[0].totalPaise).toBe(12002);
    const csv = await exportSpendingCsv(owner, q);
    expect(csv).toContain("'=1+1");
    expect(csv).not.toContain('777777');
    const res = await agent.get('/api/reports/spending?period=month&year=2024&month=2').expect(200);
    expect(res.headers['cache-control']).toContain('no-store');
    await agent.get('/api/reports/spending/export?period=month&year=2024&month=2').expect(200);
    await request(app).get('/api/reports/spending?period=year&year=2024').expect(401);
    await agent.get('/api/reports/spending?period=year&year=2024&month=2').expect(400);
    await agent.get('/api/reports/spending?period=year&year=9998').expect(400);
  });
  it('reflects corrections, deletion and restoration exactly once', async () => {
    const q = { period: 'month', year: 2024, month: 2 };
    const expense = ids[1];
    await Transaction.updateOne({ _id: expense, userId: owner }, { $set: { amountPaise: 15001 } });
    expect((await getSpendingReport(owner, q)).current.expensesPaise).toBe(15001);
    await Transaction.updateOne({ _id: expense, userId: owner }, { $set: { deletedAt: new Date() } });
    expect((await getSpendingReport(owner, q)).current.expensesPaise).toBe(0);
    await Transaction.updateOne({ _id: expense, userId: owner }, { $set: { deletedAt: null } });
    expect((await getSpendingReport(owner, q)).current.expensesPaise).toBe(15001);
    const empty = await getSpendingReport(owner, { period: 'year', year: 2020 });
    expect(empty.current.savingsRate).toBeNull();
    expect(empty.current.count).toBe(0);
  });
});
