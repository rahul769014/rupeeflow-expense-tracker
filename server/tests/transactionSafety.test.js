import { loginTestUser } from './authTestSession.js';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import app from '../src/app.js';
import Category from '../src/models/Category.js';
import Transaction from '../src/models/Transaction.js';
import User from '../src/models/User.js';
import { seedDefaultCategories } from '../src/seeds/seedCategories.js';
import { cleanExpiredTransactions, RETENTION_MS } from '../src/services/transactionService.js';

const uri = process.env.NODE_ENV === 'test' && process.env.MONGO_URI
  ? new URL(process.env.MONGO_URI) : null;
if (uri) uri.pathname = '/rupeeflow_test';

async function register(email) {
  const agent = request.agent(app);
  const token = (await agent.get('/api/auth/csrf-token').expect(200)).body.data.csrfToken;
  await agent.post('/api/auth/register').set('X-CSRF-Token', token)
    .send({ name: 'Safety Test', email, password: 'TestOnly123', confirmPassword: 'TestOnly123' }).expect(201);
  await loginTestUser(agent, email, 'TestOnly123', token);
  const csrf = (await agent.get('/api/auth/csrf-token').expect(200)).body.data.csrfToken;
  return { agent, csrf };
}

describe.skipIf(!uri)('transaction safety with isolated data', () => {
  let income, expense;
  beforeAll(async () => {
    await mongoose.connect(uri.toString());
    if (mongoose.connection.name !== 'rupeeflow_test') throw new Error('Test database required');
    await seedDefaultCategories();
    income = await Category.findOne({ slug: 'salary', type: 'income', userId: null });
    expense = await Category.findOne({ slug: 'food-and-dining', type: 'expense', userId: null });
  });
  beforeEach(async () => {
    if (mongoose.connection.name !== 'rupeeflow_test') throw new Error('Test database required');
    await Transaction.deleteMany({});
    await User.deleteMany({});
  });
  afterAll(async () => {
    if (mongoose.connection.name === 'rupeeflow_test') {
      await Transaction.deleteMany({});
      await User.deleteMany({});
    }
    await mongoose.disconnect();
  });
  async function create(owner, type, amount) {
    const result = await owner.agent.post('/api/transactions').set('X-CSRF-Token', owner.csrf)
      .send({ type, amount, categoryId: String((type === 'income' ? income : expense)._id), date: '2026-10-10', title: 'Synthetic' }).expect(201);
    return result.body.data.transaction;
  }
  it('records corrections and rejects stale concurrent writes for both types', async () => {
    const owner = await register('owner@example.test');
    for (const type of ['income', 'expense']) {
      const tx = await create(owner, type, '10.25');
      const results = await Promise.all(['12.50', '13.75'].map(amount =>
        owner.agent.patch('/api/transactions/' + tx.id).set('X-CSRF-Token', owner.csrf)
          .send({ amount, revision: tx.revision })));
      expect(results.map(r => r.status).sort()).toEqual([200, 409]);
      const history = (await owner.agent.get('/api/transactions/' + tx.id + '/history').expect(200)).body.data.history;
      expect(history).toHaveLength(1);
      expect(history[0].before.amountPaise).toBe(1025);
      expect([1250, 1375]).toContain(history[0].after.amountPaise);
      expect(history[0].at).toBeTruthy();
    }
  });
  it('excludes deleted entries from lists and dashboard, restores once, and enforces ownership and CSRF', async () => {
    const owner = await register('owner@example.test');
    const other = await register('other@example.test');
    const tx = await create(owner, 'expense', '19.99');
    await other.agent.get('/api/transactions/' + tx.id + '/history').expect(404);
    await other.agent.delete('/api/transactions/' + tx.id).set('X-CSRF-Token', other.csrf).expect(404);
    await owner.agent.delete('/api/transactions/' + tx.id).expect(403);
    const deleted = (await owner.agent.delete('/api/transactions/' + tx.id + '?revision=0')
      .set('X-CSRF-Token', owner.csrf).expect(200)).body.data;
    await other.agent.post('/api/transactions/' + tx.id + '/restore').set('X-CSRF-Token', other.csrf).send({}).expect(404);
    expect((await owner.agent.get('/api/transactions').expect(200)).body.data.summary.totalOutflowPaise).toBe(0);
    expect((await owner.agent.get('/api/dashboard/summary?month=2026-10').expect(200)).body.data.monthlySummary.expensesPaise).toBe(0);
    expect((await owner.agent.get('/api/transactions/recently-deleted').expect(200)).body.data.transactions).toHaveLength(1);
    await owner.agent.post('/api/transactions/' + tx.id + '/restore').send({ revision: deleted.revision }).expect(403);
    const restores = await Promise.all([1, 2].map(() => owner.agent.post('/api/transactions/' + tx.id + '/restore')
      .set('X-CSRF-Token', owner.csrf).send({ revision: deleted.revision })));
    expect(restores.filter(r => r.status === 200)).toHaveLength(1);
    expect((await owner.agent.get('/api/transactions').expect(200)).body.data.summary.totalOutflowPaise).toBe(1999);
    expect((await owner.agent.get('/api/dashboard/summary?month=2026-10').expect(200)).body.data.monthlySummary.expensesPaise).toBe(1999);
  });
  it('expires only deleted records after 30 days and blocks late restore', async () => {
    const owner = await register('expiry@example.test');
    const tx = await create(owner, 'income', '20');
    await owner.agent.delete('/api/transactions/' + tx.id).set('X-CSRF-Token', owner.csrf).expect(200);
    await Transaction.updateOne({ _id: tx.id }, { $set: { deletedAt: new Date(Date.now() - RETENTION_MS - 1000) } });
    await owner.agent.post('/api/transactions/' + tx.id + '/restore').set('X-CSRF-Token', owner.csrf).send({}).expect(409);
    const active = await create(owner, 'income', '30');
    expect((await cleanExpiredTransactions()).deletedCount).toBe(1);
    expect(await Transaction.exists({ _id: active.id })).toBeTruthy();
  });
});

