import { loginTestUser } from './authTestSession.js';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import app from '../src/app.js';
import { disconnectDB } from '../src/config/db.js';
import User from '../src/models/User.js';
import Transaction from '../src/models/Transaction.js';
import { DEMO_USER_CREDENTIALS } from '../src/seeds/seedCategories.js';
import { parseStrictDate, listTransactionsQuerySchema } from '../src/validators/transactionValidator.js';

const uri = process.env.PAYMENT_TEST_MONGO_URI || '';
const isolated = process.env.NODE_ENV === 'test' && uri === 'mongodb://127.0.0.1:27028/rupeeflow_test?replicaSet=paymentTest';

async function csrf(agent) {
  return (await agent.get('/api/auth/csrf-token').expect(200)).body.data.csrfToken;
}

async function demoLogin() {
  const agent = request.agent(app);
  const token = await csrf(agent);
  const res = await agent.post('/api/auth/login').set('X-CSRF-Token', token)
    .send({ email: DEMO_USER_CREDENTIALS.email, password: DEMO_USER_CREDENTIALS.password }).expect(200);
  return { agent, user: res.body.data.user, token: res.body.data.csrfToken };
}

async function register() {
  const agent = request.agent(app);
  const token = await csrf(agent);
  const res = await agent.post('/api/auth/register').set('X-CSRF-Token', token)
    .send({ name: 'Test Student', email: 'security-test@example.com', password: 'Password123', confirmPassword: 'Password123' }).expect(201);
  const login = await loginTestUser(agent, 'security-test@example.com', 'Password123', token);
  return { agent, token: login.body.data.csrfToken, cookie: login.headers['set-cookie'].find(c => c.startsWith('token=')) };
}

describe('strict transaction dates', () => {
  it('accepts leap days and explicit offsets and preserves end-of-day filtering', () => {
    expect(parseStrictDate('2024-02-29').toISOString()).toBe('2024-02-29T00:00:00.000Z');
    expect(parseStrictDate('2024-02-29T12:30:00+05:30').toISOString()).toBe('2024-02-29T07:00:00.000Z');
    expect(parseStrictDate('2024-02-29', { endOfDay: true }).toISOString()).toBe('2024-02-29T23:59:59.999Z');
  });
  it.each(['2025-02-29', '2024-04-31', '2024-13-01', '2024-01-01T24:00:00Z', '2024-01-01T12:60:00Z', '2024-01-01T12:00:60Z', '2024-01-01T12:00:00+24:00', '2024-01-01T12:00:00', 'not a date'])('rejects %s', value => {
    expect(parseStrictDate(value)).toBeNull();
    expect(listTransactionsQuerySchema.safeParse({ startDate: value }).success).toBe(false);
  });
  it('rejects reversed date ranges', () => {
    expect(listTransactionsQuerySchema.safeParse({ startDate: '2025-02-02', endDate: '2025-02-01' }).success).toBe(false);
  });
});

describe.skipIf(!isolated)('isolated application security', () => {
  beforeAll(async () => {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
    if (mongoose.connection.name !== 'rupeeflow_test') throw Error('Refusing non-test database');
  });
  afterAll(async () => { await disconnectDB(); });

  it('isolates demo data and rejects account and payment mutations', async () => {
    const first = await demoLogin();
    const second = await demoLogin();
    expect(first.user.id).not.toBe(second.user.id);
    expect(first.user.isDemoSession).toBe(true);
    const secondCount = await Transaction.countDocuments({ userId: second.user.id });
    expect(secondCount).toBeGreaterThan(0);
    await Transaction.deleteMany({ userId: first.user.id });
    expect(await Transaction.countDocuments({ userId: second.user.id })).toBe(secondCount);
    await first.agent.patch('/api/users/profile').set('X-CSRF-Token', first.token).send({ name: 'Changed Name' }).expect(403);
    await first.agent.patch('/api/users/password').set('X-CSRF-Token', first.token).send({}).expect(403);
    await first.agent.post('/api/payments/create-order').set('X-CSRF-Token', first.token).send({}).expect(403);
    await first.agent.post('/api/auth/logout').set('X-CSRF-Token', first.token).send({}).expect(200);
    await second.agent.get('/api/auth/me').expect(200);
    const login = request.agent(app);
    const loginCsrf = await csrf(login);
    await login.post('/api/auth/login').set('X-CSRF-Token', loginCsrf)
      .send({ email: DEMO_USER_CREDENTIALS.email, password: 'incorrect-password' }).expect(401);
  });

  it('expires demo sessions server-side', async () => {
    const demo = await demoLogin();
    await User.updateOne({ _id: demo.user.id }, { $set: { demoExpiresAt: new Date(Date.now() - 1000) } });
    await demo.agent.get('/api/auth/me').expect(401);
  });

  it('revokes copied tokens on logout and preserves the session if revocation fails', async () => {
    const { agent, token, cookie } = await register();
    const spy = vi.spyOn(User, 'updateOne').mockRejectedValueOnce(Error('Simulated database failure'));
    try {
      const failed = await agent.post('/api/auth/logout').set('X-CSRF-Token', token).send({});
      expect(failed.status).toBe(500);
      expect(failed.headers['set-cookie']).toBeUndefined();
    } finally { spy.mockRestore(); }
    await request(app).get('/api/auth/me').set('Cookie', cookie).expect(200);
    await agent.post('/api/auth/logout').set('X-CSRF-Token', token).send({}).expect(200);
    await request(app).get('/api/auth/me').set('Cookie', cookie).expect(401);
  });

  it('rotates sessions on password changes', async () => {
    const agent = request.agent(app);
    const loginCsrf = await csrf(agent);
    const res = await agent.post('/api/auth/login').set('X-CSRF-Token', loginCsrf)
      .send({ email: 'security-test@example.com', password: 'Password123' }).expect(200);
    const cookie = res.headers['set-cookie'].find(c => c.startsWith('token='));
    await agent.patch('/api/users/password').set('X-CSRF-Token', res.body.data.csrfToken)
      .send({ currentPassword: 'Password123', newPassword: 'NewPassword456', confirmNewPassword: 'NewPassword456' }).expect(200);
    await request(app).get('/api/auth/me').set('Cookie', cookie).expect(401);
    await agent.get('/api/auth/me').expect(200);
    const passwordCsrf = await csrf(agent);
    await agent.patch('/api/users/password').set('X-CSRF-Token', passwordCsrf)
      .send({ currentPassword: 'Password123', newPassword: 'AnotherPassword789', confirmNewPassword: 'AnotherPassword789' }).expect(400);
  });
});
