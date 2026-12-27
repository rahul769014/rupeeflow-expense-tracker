import { loginTestUser } from './authTestSession.js';
import { randomBytes, randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import app from '../src/app.js';
import User from '../src/models/User.js';

const uri = process.env.PAYMENT_TEST_MONGO_URI || '';
const isolated = process.env.NODE_ENV === 'test' && uri === 'mongodb://127.0.0.1:27028/rupeeflow_test?replicaSet=paymentTest';

describe.skipIf(!isolated)('password login round trip', () => {
  let userId;
  beforeAll(async () => {
    await mongoose.connect(uri);
    if (mongoose.connection.name !== 'rupeeflow_test') throw Error('Refusing non-test database');
  });
  afterAll(async () => {
    if (mongoose.connection.name === 'rupeeflow_test' && userId) await User.deleteOne({ _id: userId });
    await mongoose.disconnect();
  });

  it('persists the new hash, revokes old sessions and accepts only the new password', async () => {
    const email = 'roundtrip-' + randomUUID() + '@example.test';
    const oldValue = 'A1-' + randomBytes(20).toString('hex');
    const newValue = 'B2-' + randomBytes(20).toString('hex');
    const agent = request.agent(app);
    const csrf = async () => (await agent.get('/api/auth/csrf-token').expect(200)).body.data.csrfToken;
    let token = await csrf();
    const registered = await agent.post('/api/auth/register').set('X-CSRF-Token', token)
      .send({ name: 'Roundtrip Test', email, password: oldValue, confirmPassword: oldValue }).expect(201);
    userId = registered.body.data.user.id;
    const login = await loginTestUser(agent, email, oldValue, token);
    token = login.body.data.csrfToken;
    const oldCookie = login.headers['set-cookie'].find(value => value.startsWith('token='));
    await agent.patch('/api/users/password').set('X-CSRF-Token', token)
      .send({ currentPassword: oldValue, newPassword: newValue, confirmNewPassword: newValue }).expect(200);
    const stored = await User.findOne({ _id: userId }).select('+passwordHash');
    expect(await bcrypt.compare(newValue, stored.passwordHash)).toBe(true);
    expect(await bcrypt.compare(oldValue, stored.passwordHash)).toBe(false);
    await request(app).get('/api/auth/me').set('Cookie', oldCookie).expect(401);
    await agent.get('/api/auth/me').expect(200);
    await agent.post('/api/auth/logout').set('X-CSRF-Token', token).expect(200);
    await agent.post('/api/auth/login').set('X-CSRF-Token', token).send({ email, password: oldValue }).expect(401);
    const loggedIn = await agent.post('/api/auth/login').set('X-CSRF-Token', token)
      .send({ email, password: newValue }).expect(200);
    expect(loggedIn.body.data.user.id).toBe(userId);
    await agent.get('/api/auth/me').expect(200);
  }, 15000);
});
