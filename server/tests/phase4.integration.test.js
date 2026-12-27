import { loginTestUser } from './authTestSession.js';
import 'dotenv/config';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import app from '../src/app.js';
import { disconnectDB } from '../src/config/db.js';
import Category from '../src/models/Category.js';
import Transaction from '../src/models/Transaction.js';
import User from '../src/models/User.js';
import { seedDefaultCategories, seedDemoAccount } from '../src/seeds/seedCategories.js';

function getIsolatedTestMongoUri() {
  const rawUri = process.env.MONGO_URI?.trim();
  if (!rawUri) return '';

  const parsed = new URL(rawUri);
  parsed.pathname = '/rupeeflow_test';
  return parsed.toString();
}

const testMongoUri = getIsolatedTestMongoUri();
const hasTestDb = Boolean(testMongoUri) && process.env.NODE_ENV === 'test';

async function registerAgent(name, email) {
  const agent = request.agent(app);
  const csrfRes = await agent.get('/api/auth/csrf-token');
  const csrfToken = csrfRes.body.data.csrfToken;

  const regRes = await agent
    .post('/api/auth/register')
    .set('X-CSRF-Token', csrfToken)
    .send({
      name,
      email,
      password: 'Password123',
      confirmPassword: 'Password123',
    })
    .expect(201);

  await loginTestUser(agent, email, 'Password123', csrfToken);
  const refreshedCsrfRes = await agent.get('/api/auth/csrf-token');

  return {
    agent,
    csrfToken: refreshedCsrfRes.body.data.csrfToken,
    user: regRes.body.data.user,
  };
}

describe.skipIf(!hasTestDb)('Phase 4 Categories, Transactions & Dashboard integration (rupeeflow_test)', () => {
  let categories = [];
  let salaryCat;
  let freelanceCat;
  let foodCat;
  let rentCat;
  let travelCat;

  beforeAll(async () => {
    process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_jwt_secret_for_phase4_integration_123456';
    await mongoose.connect(testMongoUri, { serverSelectionTimeoutMS: 10000 });
    if (mongoose.connection.name !== 'rupeeflow_test') {
      throw new Error(`Refusing to run integration tests on non-test DB: ${mongoose.connection.name}`);
    }
    await seedDefaultCategories();
    categories = await Category.find({ isDefault: true, userId: null });
    salaryCat = categories.find((c) => c.slug === 'salary' && c.type === 'income');
    freelanceCat = categories.find((c) => c.slug === 'freelance' && c.type === 'income');
    foodCat = categories.find((c) => c.slug === 'food-and-dining' && c.type === 'expense');
    rentCat = categories.find((c) => c.slug === 'housing-rent' && c.type === 'expense');
    travelCat = categories.find((c) => c.slug === 'transportation' && c.type === 'expense');
  });

  beforeEach(async () => {
    await Promise.all([User.deleteMany({}), Transaction.deleteMany({})]);
  });

  afterAll(async () => {
    if (mongoose.connection.readyState === 1 && mongoose.connection.name === 'rupeeflow_test') {
      await Promise.all([User.deleteMany({}), Transaction.deleteMany({})]);
    }
    await disconnectDB();
  });

  it('lists 14 seeded categories and supports ?type=income|expense filtering', async () => {
    const { agent } = await registerAgent('Arjun Mehta', 'cat.test@example.com');

    const allRes = await agent.get('/api/categories').expect(200);
    expect(allRes.body.data.categories).toHaveLength(14);

    const incomeRes = await agent.get('/api/categories?type=income').expect(200);
    expect(incomeRes.body.data.categories).toHaveLength(5);

    const expenseRes = await agent.get('/api/categories?type=expense').expect(200);
    expect(expenseRes.body.data.categories).toHaveLength(9);

    const badRes = await agent.get('/api/categories?type=invalid').expect(400);
    expect(badRes.body.success).toBe(false);
  });

  it('enforces CSRF, category type matching, optional fields, CRUD, and cross-user isolation', async () => {
    const { agent: agentA, csrfToken: csrfA } = await registerAgent('User A', 'usera.tx@example.com');
    const { agent: agentB, csrfToken: csrfB, user: userB } = await registerAgent(
      'User B',
      'userb.tx@example.com'
    );

    // Missing CSRF rejected with 403
    await agentA
      .post('/api/transactions')
      .send({
        type: 'expense',
        amount: '640',
        categoryId: String(foodCat._id),
        date: '2026-10-15',
      })
      .expect(403);

    // Mismatched category type rejected with 400
    const mismatchRes = await agentA
      .post('/api/transactions')
      .set('X-CSRF-Token', csrfA)
      .send({
        type: 'expense',
        amount: '640',
        categoryId: String(salaryCat._id),
        date: '2026-10-15',
      });
    expect(mismatchRes.status).toBe(400);

    // Valid creation with optional fields omitted + attempt to spoof userId ignored
    const createRes = await agentA
      .post('/api/transactions')
      .set('X-CSRF-Token', csrfA)
      .send({
        type: 'expense',
        amount: '19.99',
        categoryId: String(foodCat._id),
        date: '2026-10-15',
        userId: userB.id,
      });

    expect(createRes.status).toBe(201);
    const txId = createRes.body.data.transaction.id;
    expect(createRes.body.data.transaction.amountPaise).toBe(1999);
    expect(createRes.body.data.transaction.amount).toBe(19.99);
    expect(createRes.body.data.transaction.title).toBe('');
    expect(createRes.body.data.transaction.paymentMethod).toBeNull();

    // User A can read & update own transaction
    const getARes = await agentA.get(`/api/transactions/${txId}`).expect(200);
    expect(getARes.body.data.transaction.id).toBe(txId);

    const patchARes = await agentA
      .patch(`/api/transactions/${txId}`)
      .set('X-CSRF-Token', csrfA)
      .send({
        title: 'Swiggy Order',
        amount: '640.50',
        paymentMethod: 'Digital / UPI',
      })
      .expect(200);
    expect(patchARes.body.data.transaction.amountPaise).toBe(64050);
    expect(patchARes.body.data.transaction.paymentMethod).toBe('Digital / UPI');

    // Clear optional paymentMethod with empty string
    const clearMethodRes = await agentA
      .patch(`/api/transactions/${txId}`)
      .set('X-CSRF-Token', csrfA)
      .send({ paymentMethod: '' })
      .expect(200);
    expect(clearMethodRes.body.data.transaction.paymentMethod).toBeNull();

    // Reject PATCH that switches type without matching category
    await agentA
      .patch(`/api/transactions/${txId}`)
      .set('X-CSRF-Token', csrfA)
      .send({ type: 'income' })
      .expect(400);

    // Reject empty PATCH body (400) and invalid transaction ID format (400)
    await agentA
      .patch(`/api/transactions/${txId}`)
      .set('X-CSRF-Token', csrfA)
      .send({})
      .expect(400);
    await agentA.get('/api/transactions/not-an-object-id').expect(400);

    // Reject HTTP POST with numeric amount or invalid calendar date (400 Validation failed)
    const badPostRes = await agentA
      .post('/api/transactions')
      .set('X-CSRF-Token', csrfA)
      .send({
        type: 'expense',
        amount: 640,
        categoryId: String(foodCat._id),
        date: '2026-02-31',
      });
    expect(badPostRes.status).toBe(400);
    expect(badPostRes.body.success).toBe(false);
    expect(badPostRes.body.errors.length).toBeGreaterThanOrEqual(1);

    // Allow PATCH switching both type and matching category together
    const switchTypeRes = await agentA
      .patch(`/api/transactions/${txId}`)
      .set('X-CSRF-Token', csrfA)
      .send({ type: 'income', categoryId: String(salaryCat._id) })
      .expect(200);
    expect(switchTypeRes.body.data.transaction.type).toBe('income');
    expect(switchTypeRes.body.data.transaction.category.slug).toBe('salary');

    // User B cannot read, update, or delete User A's transaction (must return 404)
    await agentB.get(`/api/transactions/${txId}`).expect(404);
    await agentB
      .patch(`/api/transactions/${txId}`)
      .set('X-CSRF-Token', csrfB)
      .send({ title: 'Hacked' })
      .expect(404);
    await agentB
      .delete(`/api/transactions/${txId}`)
      .set('X-CSRF-Token', csrfB)
      .expect(404);

    // User B's list and dashboard remain empty (arrays empty, totals 0, null deltas)
    const listB = await agentB.get('/api/transactions').expect(200);
    expect(listB.body.data.transactions).toHaveLength(0);
    expect(listB.body.data.summary.filteredCount).toBe(0);

    const dashB = await agentB.get('/api/dashboard/summary?month=2026-10').expect(200);
    expect(dashB.body.data.overall.availableBalancePaise).toBe(0);
    expect(dashB.body.data.monthlyCashFlow).toEqual([]);
    expect(dashB.body.data.categoryExpenseBreakdown).toEqual([]);
    expect(dashB.body.data.recentTransactions).toEqual([]);
    expect(dashB.body.data.monthlySummary.incomeChangePercent).toBeNull();

    // User A deletes own transaction cleanly
    const delRes = await agentA
      .delete(`/api/transactions/${txId}`)
      .set('X-CSRF-Token', csrfA)
      .expect(200);
    expect(delRes.body.data.deletedId).toBe(txId);
    await agentA.get(`/api/transactions/${txId}`).expect(404);
  });

  it('supports search, filtering, sorting, pagination, and exact integer paise Dashboard aggregations', async () => {
    const { agent, csrfToken } = await registerAgent('Arjun Flow', 'dash.test@example.com');

    const entries = [
      // Sep 2026 (previous month)
      {
        type: 'income',
        title: 'September Salary',
        amount: '50000.00',
        categoryId: String(salaryCat._id),
        date: '2026-09-01',
        paymentMethod: 'Digital / UPI',
      },
      {
        type: 'expense',
        title: 'September Rent',
        amount: '15000.00',
        categoryId: String(rentCat._id),
        date: '2026-09-03',
        paymentMethod: 'Digital / UPI',
      },
      // Oct 2026 (target month) — includes 0.10 + 0.20 classic float trap test
      {
        type: 'income',
        title: 'October Salary',
        amount: '60000.00',
        categoryId: String(salaryCat._id),
        date: '2026-10-01',
        paymentMethod: 'Digital / UPI',
      },
      {
        type: 'income',
        title: 'Freelance UI (Bonus)',
        amount: '5000.00',
        categoryId: String(freelanceCat._id),
        date: '2026-10-05',
        paymentMethod: 'Digital / UPI',
        note: 'Client invoice #42',
      },
      {
        type: 'expense',
        title: 'October Rent',
        amount: '14500.00',
        categoryId: String(rentCat._id),
        date: '2026-10-03',
        paymentMethod: 'Digital / UPI',
      },
      {
        type: 'expense',
        title: 'Local Market Cash',
        amount: '0.10',
        categoryId: String(foodCat._id),
        date: '2026-10-12',
        paymentMethod: 'Cash',
      },
      {
        type: 'expense',
        title: 'Metro Ticket',
        amount: '0.20',
        categoryId: String(travelCat._id),
        date: '2026-10-14',
        paymentMethod: 'Cash',
      },
    ];

    for (const entry of entries) {
      await agent
        .post('/api/transactions')
        .set('X-CSRF-Token', csrfToken)
        .send(entry)
        .expect(201);
    }

    // Filter by Cash + date range + sort by amountPaise desc
    const cashRes = await agent
      .get('/api/transactions?paymentMethod=Cash&startDate=2026-10-01&endDate=2026-10-31&sortBy=amountPaise&sortOrder=desc')
      .expect(200);

    expect(cashRes.body.data.transactions).toHaveLength(2);
    expect(cashRes.body.data.transactions[0].amountPaise).toBe(20);
    expect(cashRes.body.data.transactions[1].amountPaise).toBe(10);
    expect(cashRes.body.data.summary.totalOutflowPaise).toBe(30);
    expect(cashRes.body.data.summary.totalOutflow).toBe(0.3);

    // Search with regex special characters "(Bonus)"
    const searchRes = await agent
      .get('/api/transactions?search=(Bonus)')
      .expect(200);
    expect(searchRes.body.data.transactions).toHaveLength(1);
    expect(searchRes.body.data.transactions[0].title).toBe('Freelance UI (Bonus)');

    // Filter by type=income and categoryId
    const incomeFilterRes = await agent
      .get(`/api/transactions?type=income&categoryId=${String(freelanceCat._id)}`)
      .expect(200);
    expect(incomeFilterRes.body.data.transactions).toHaveLength(1);
    expect(incomeFilterRes.body.data.summary.totalInflowPaise).toBe(500000);
    expect(incomeFilterRes.body.data.summary.totalOutflowPaise).toBe(0);

    // Pagination check (page 1 & page 2 with sortBy=date&sortOrder=asc)
    const page1 = await agent
      .get('/api/transactions?page=1&limit=3&sortBy=date&sortOrder=asc')
      .expect(200);
    expect(page1.body.data.transactions).toHaveLength(3);
    expect(page1.body.data.transactions[0].title).toBe('September Salary');
    expect(page1.body.data.pagination).toEqual({
      page: 1,
      limit: 3,
      totalItems: 7,
      totalPages: 3,
      hasNextPage: true,
      hasPrevPage: false,
    });

    const page2 = await agent
      .get('/api/transactions?page=2&limit=3&sortBy=date&sortOrder=asc')
      .expect(200);
    expect(page2.body.data.transactions).toHaveLength(3);
    expect(page2.body.data.pagination).toEqual({
      page: 2,
      limit: 3,
      totalItems: 7,
      totalPages: 3,
      hasNextPage: true,
      hasPrevPage: true,
    });

    // Dashboard for 2026-09 (previous month 2026-08 has 0 -> change percentages must be null)
    const sepDashRes = await agent.get('/api/dashboard/summary?month=2026-09').expect(200);
    expect(sepDashRes.body.data.monthlySummary.incomeChangePercent).toBeNull();
    expect(sepDashRes.body.data.monthlySummary.expenseChangePercent).toBeNull();

    // Dashboard aggregation for 2026-10
    const dashRes = await agent
      .get('/api/dashboard/summary?month=2026-10&recentLimit=4')
      .expect(200);

    const dash = dashRes.body.data;
    expect(dash.overall).toEqual({
      totalIncomePaise: 11500000,
      totalIncome: 115000,
      totalExpensesPaise: 2950030,
      totalExpenses: 29500.3,
      availableBalancePaise: 8549970,
      availableBalance: 85499.7,
    });

    expect(dash.monthlySummary.month).toBe('2026-10');
    expect(dash.monthlySummary.incomePaise).toBe(6500000);
    expect(dash.monthlySummary.expensesPaise).toBe(1450030);
    expect(dash.monthlySummary.netPaise).toBe(5049970);
    expect(dash.monthlySummary.incomeChangePercent).toBe(30); // 50k -> 65k
    expect(dash.monthlyCashFlow).toHaveLength(6);
    expect(dash.monthlyCashFlow[5].month).toBe('2026-10');
    expect(dash.categoryExpenseBreakdown).toHaveLength(3);
    expect(dash.categoryExpenseBreakdown[0].slug).toBe('housing-rent');
    expect(dash.recentTransactions).toHaveLength(4);
    expect(dash.recentTransactions[0].title).toBe('Metro Ticket');

    const tieEntries = await Promise.all(['Amount Tie A', 'Amount Tie B'].map(title => agent
      .post('/api/transactions').set('X-CSRF-Token', csrfToken)
      .send({ type: 'expense', title, amount: '42.00', categoryId: String(foodCat._id), date: '2026-10-20' }).expect(201)));
    const tiedIds = tieEntries.map(response => response.body.data.transaction.id);
    const amountAscending = await agent.get('/api/transactions?sortBy=amountPaise&sortOrder=asc&limit=50').expect(200);
    const amountDescending = await agent.get('/api/transactions?sortBy=amountPaise&sortOrder=desc&limit=50').expect(200);
    const ascendingTieIds = amountAscending.body.data.transactions.filter(row => tiedIds.includes(row.id)).map(row => row.id);
    const descendingTieIds = amountDescending.body.data.transactions.filter(row => tiedIds.includes(row.id)).map(row => row.id);
    expect(ascendingTieIds).toEqual([...tiedIds].sort().reverse());
    expect(descendingTieIds).toEqual([...tiedIds].sort().reverse());
  });

  it('idempotently seeds demo@rupeeflow.app with realistic transactions and allows demo login', async () => {
    const firstSeed = await seedDemoAccount();
    expect(firstSeed.userCreated).toBe(true);
    expect(firstSeed.transactionsInserted).toBe(15);
    expect(firstSeed.totalDemoTransactions).toBe(15);

    const secondSeed = await seedDemoAccount();
    expect(secondSeed.userCreated).toBe(false);
    expect(secondSeed.transactionsInserted).toBe(0);
    expect(secondSeed.totalDemoTransactions).toBe(15);

    const agent = request.agent(app);
    const csrfRes = await agent.get('/api/auth/csrf-token').expect(200);

    const loginRes = await agent
      .post('/api/auth/login')
      .set('X-CSRF-Token', csrfRes.body.data.csrfToken)
      .send({ email: 'demo@rupeeflow.app', password: 'Demo@1234' })
      .expect(200);

    expect(loginRes.body.data.user.isDemoSession).toBe(true);

    const dashRes = await agent.get('/api/dashboard/summary').expect(200);
    expect(dashRes.body.data.overall.totalIncomePaise).toBeGreaterThan(0);
    expect(dashRes.body.data.overall.totalExpensesPaise).toBeGreaterThan(0);
    expect(dashRes.body.data.categoryExpenseBreakdown.length).toBeGreaterThanOrEqual(4);
  });

  it('creates isolated demo sessions without affecting regular users', async () => {
    // Register a regular user with 1 custom transaction that must remain untouched
    const { agent: regularAgent, csrfToken: regularCsrf, user: regularUser } = await registerAgent(
      'Regular User',
      'regular.user@example.com'
    );
    await regularAgent
      .post('/api/transactions')
      .set('X-CSRF-Token', regularCsrf)
      .send({
        type: 'expense',
        title: 'Regular Coffee',
        amount: '150.00',
        categoryId: String(foodCat._id),
        date: '2026-12-09',
      })
      .expect(201);

    // Demo user does not exist yet in DB; logging in auto-seeds user + 15 transactions
    const demoAgent = request.agent(app);
    let demoCsrf = (await demoAgent.get('/api/auth/csrf-token').expect(200)).body.data.csrfToken;

    const demoLoginRes = await demoAgent
      .post('/api/auth/login')
      .set('X-CSRF-Token', demoCsrf)
      .send({ email: 'demo@rupeeflow.app', password: 'Demo@1234' })
      .expect(200);

    const demoUserId = demoLoginRes.body.data.user.id;
    demoCsrf = demoLoginRes.body.data.csrfToken;
    expect(await Transaction.countDocuments({ userId: demoUserId })).toBe(15);

    // Mutate demo data (add 1 custom transaction)
    await demoAgent
      .post('/api/transactions')
      .set('X-CSRF-Token', demoCsrf)
      .send({
        type: 'expense',
        title: 'Temporary Guest Expense',
        amount: '999.00',
        categoryId: String(foodCat._id),
        date: '2026-12-09',
      })
      .expect(201);
    expect(await Transaction.countDocuments({ userId: demoUserId })).toBe(16);

    // Logout revokes the session. A fresh login gets a separate dataset.
    await demoAgent.post('/api/auth/logout').set('X-CSRF-Token', demoCsrf).expect(200);
    expect(await Transaction.countDocuments({ userId: demoUserId })).toBe(16);
    const guestEntry = await Transaction.findOne({
      userId: demoUserId,
      title: 'Temporary Guest Expense',
    });
    expect(guestEntry).not.toBeNull();

    // Regular user's data remains completely untouched
    expect(await Transaction.countDocuments({ userId: regularUser.id })).toBe(1);
    const regularList = await regularAgent.get('/api/transactions').expect(200);
    expect(regularList.body.data.transactions[0].title).toBe('Regular Coffee');

    // Demo user cannot call DELETE /api/transactions permanently (403)
    const demoCsrf2 = (await demoAgent.get('/api/auth/csrf-token').expect(200)).body.data.csrfToken;
    const freshDemo = await demoAgent
      .post('/api/auth/login')
      .set('X-CSRF-Token', demoCsrf2)
      .send({ email: 'demo@rupeeflow.app', password: 'Demo@1234' })
      .expect(200);
    expect(freshDemo.body.data.user.id).not.toBe(demoUserId);
    expect(await Transaction.countDocuments({ userId: freshDemo.body.data.user.id })).toBe(15);
    const demoAuthCsrf = (await demoAgent.get('/api/auth/csrf-token').expect(200)).body.data.csrfToken;
    await demoAgent.delete('/api/transactions').set('X-CSRF-Token', demoAuthCsrf).expect(403);

    // Regular user can clear all own transactions via DELETE /api/transactions
    const clearRes = await regularAgent
      .delete('/api/transactions')
      .set('X-CSRF-Token', regularCsrf)
      .expect(200);
    expect(clearRes.body.data.deletedCount).toBe(1);
    expect(await Transaction.countDocuments({ userId: regularUser.id, deletedAt: null })).toBe(0);
  });
});
