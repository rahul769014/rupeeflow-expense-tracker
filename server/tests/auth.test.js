import { loginTestUser } from './authTestSession.js';
import 'dotenv/config';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import app from '../src/app.js';
import { connectDB, disconnectDB } from '../src/config/db.js';
import User from '../src/models/User.js';

function getIsolatedTestMongoUri() {
  const rawUri = process.env.MONGO_URI?.trim();
  if (!rawUri) return '';

  const parsed = new URL(rawUri);
  parsed.pathname = '/rupeeflow_test';
  return parsed.toString();
}

const testMongoUri = getIsolatedTestMongoUri();
const hasTestDb = Boolean(testMongoUri) && process.env.NODE_ENV === 'test';

async function getCsrfContext(agent) {
  const res = await agent.get('/api/auth/csrf-token');
  return res.body.data.csrfToken;
}

describe.skipIf(!hasTestDb)('Auth & User Profile integration flows (rupeeflow_test)', () => {
  beforeAll(async () => {
    process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_jwt_secret_for_integration_tests_123456';
    await mongoose.connect(testMongoUri, { serverSelectionTimeoutMS: 10000 });
    if (mongoose.connection.name !== 'rupeeflow_test') {
      throw new Error(`Refusing to run integration tests on non-test DB: ${mongoose.connection.name}`);
    }
  });

  beforeEach(async () => {
    await User.deleteMany({});
  });

  afterAll(async () => {
    if (mongoose.connection.readyState === 1 && mongoose.connection.name === 'rupeeflow_test') {
      await User.deleteMany({});
    }
    await disconnectDB();
  });

  it('registers without a session, then logs in with an HttpOnly cookie and rejects duplicate email', async () => {
    const agent = request.agent(app);
    const csrfToken = await getCsrfContext(agent);

    const registerRes = await agent
      .post('/api/auth/register')
      .set('X-CSRF-Token', csrfToken)
      .send({
        name: 'Arjun Mehta',
        email: 'Arjun.Mehta@Example.com',
        password: 'Password123',
        confirmPassword: 'Password123',
      });

    expect(registerRes.status).toBe(201);
    expect(registerRes.body.success).toBe(true);
    expect(registerRes.body.data.user.email).toBe('arjun.mehta@example.com');
    expect(registerRes.body.data.user.passwordHash).toBeUndefined();
    expect(registerRes.body.data.token).toBeUndefined();

    expect(registerRes.headers['set-cookie'] || []).not.toEqual(expect.arrayContaining([expect.stringMatching(/^token=/)]));
    await agent.get('/api/auth/me').expect(401);
    const login = await loginTestUser(agent, 'arjun.mehta@example.com', 'Password123', csrfToken);
    const setCookies = login.headers['set-cookie']?.join(';') || '';
    expect(setCookies).toContain('token=');
    expect(setCookies).toContain('HttpOnly');

    const meRes = await agent.get('/api/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.id).toBe(registerRes.body.data.user.id);

    const dupCsrf = await getCsrfContext(agent);
    const dupRes = await agent
      .post('/api/auth/register')
      .set('X-CSRF-Token', dupCsrf)
      .send({
        name: 'Another Arjun',
        email: 'arjun.mehta@example.com',
        password: 'Password123',
        confirmPassword: 'Password123',
      });
    expect(dupRes.status).toBe(409);
  });

  it('returns identical 401 message for unknown email and wrong password, then logs in and logs out', async () => {
    const agent = request.agent(app);
    let csrfToken = await getCsrfContext(agent);

    await agent
      .post('/api/auth/register')
      .set('X-CSRF-Token', csrfToken)
      .send({
        name: 'Priya Sharma',
        email: 'priya@example.com',
        password: 'Password123',
        confirmPassword: 'Password123',
      })
      .expect(201);
    await loginTestUser(agent, 'priya@example.com', 'Password123', csrfToken);

    csrfToken = await getCsrfContext(agent);
    await agent.post('/api/auth/logout').set('X-CSRF-Token', csrfToken).expect(200);

    const afterLogoutMe = await agent.get('/api/auth/me');
    expect(afterLogoutMe.status).toBe(401);

    const unknownEmailRes = await agent
      .post('/api/auth/login')
      .set('X-CSRF-Token', csrfToken)
      .send({ email: 'nobody@example.com', password: 'Password123' });

    const wrongPassRes = await agent
      .post('/api/auth/login')
      .set('X-CSRF-Token', csrfToken)
      .send({ email: 'priya@example.com', password: 'WrongPassword1' });

    expect(unknownEmailRes.status).toBe(401);
    expect(wrongPassRes.status).toBe(401);
    expect(unknownEmailRes.body.message).toBe('Invalid email or password');
    expect(wrongPassRes.body.message).toBe('Invalid email or password');

    const okLogin = await agent
      .post('/api/auth/login')
      .set('X-CSRF-Token', csrfToken)
      .send({ email: 'priya@example.com', password: 'Password123' });
    expect(okLogin.status).toBe(200);
    expect(okLogin.body.data.user.email).toBe('priya@example.com');
  });

  it('accepts the first login after a cold database reconnect with a synthetic account', async () => {
    await mongoose.disconnect();
    await connectDB();

    const agent = request.agent(app);
    let csrfToken = await getCsrfContext(agent);
    const account = { name: 'Cold Start Test', email: `cold-start-${Date.now()}@example.test`,
      password: 'SyntheticPass123', confirmPassword: 'SyntheticPass123' };
    await agent.post('/api/auth/register').set('X-CSRF-Token', csrfToken).send(account).expect(201);
    await agent.get('/api/auth/me').expect(401);
    await loginTestUser(agent, account.email, account.password, csrfToken);
    csrfToken = await getCsrfContext(agent);
    await agent.post('/api/auth/logout').set('X-CSRF-Token', csrfToken).expect(200);

    csrfToken = await getCsrfContext(agent);
    const firstLogin = await agent.post('/api/auth/login').set('X-CSRF-Token', csrfToken)
      .send({ email: account.email, password: account.password });
    expect(firstLogin.status).toBe(200);
    expect(firstLogin.body.data.user.email).toBe(account.email);
    await agent.get('/api/auth/me').expect(200);
  });

  it('updates authenticated user profile and password while isolating user accounts', async () => {
    const agentA = request.agent(app);
    const agentB = request.agent(app);

    let csrfA = await getCsrfContext(agentA);
    const userARes = await agentA
      .post('/api/auth/register')
      .set('X-CSRF-Token', csrfA)
      .send({
        name: 'User A',
        email: 'usera@example.com',
        password: 'Password123',
        confirmPassword: 'Password123',
      })
      .expect(201);

    let csrfB = await getCsrfContext(agentB);
    const userBRes = await agentB
      .post('/api/auth/register')
      .set('X-CSRF-Token', csrfB)
      .send({
        name: 'User B',
        email: 'userb@example.com',
        password: 'Password123',
        confirmPassword: 'Password123',
      })
      .expect(201);

    await loginTestUser(agentA, 'usera@example.com', 'Password123', csrfA);
    await loginTestUser(agentB, 'userb@example.com', 'Password123', csrfB);
    csrfA = await getCsrfContext(agentA);
    csrfB = await getCsrfContext(agentB);

    // User A updates profile (attempting to pass userId in body must be ignored/isolated)
    csrfA = await getCsrfContext(agentA);
    const updateRes = await agentA
      .patch('/api/users/profile')
      .set('X-CSRF-Token', csrfA)
      .send({ name: 'User A Updated', userId: userBRes.body.data.user.id });

    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.user.id).toBe(userARes.body.data.user.id);
    expect(updateRes.body.data.user.name).toBe('User A Updated');

    // User B profile remains untouched
    const meB = await agentB.get('/api/auth/me');
    expect(meB.body.data.user.name).toBe('User B');

    // Wrong currentPassword rejected with 401
    const wrongCurrentRes = await agentA
      .patch('/api/users/password')
      .set('X-CSRF-Token', csrfA)
      .send({
        currentPassword: 'WrongPassword1',
        newPassword: 'NewPassword456',
        confirmNewPassword: 'NewPassword456',
      });
    expect(wrongCurrentRes.status).toBe(400);

    // Same-as-current and >72 UTF-8 byte password rejected with 400
    const samePassRes = await agentA
      .patch('/api/users/password')
      .set('X-CSRF-Token', csrfA)
      .send({
        currentPassword: 'Password123',
        newPassword: 'Password123',
        confirmNewPassword: 'Password123',
      });
    expect(samePassRes.status).toBe(400);

    const over72NewPass = 'a1' + '🔥'.repeat(18);
    const over72Res = await agentA
      .patch('/api/users/password')
      .set('X-CSRF-Token', csrfA)
      .send({
        currentPassword: 'Password123',
        newPassword: over72NewPass,
        confirmNewPassword: over72NewPass,
      });
    expect(over72Res.status).toBe(400);

    // Valid password change succeeds and authenticates with new password
    const changePassRes = await agentA
      .patch('/api/users/password')
      .set('X-CSRF-Token', csrfA)
      .send({
        currentPassword: 'Password123',
        newPassword: 'NewPassword456',
        confirmNewPassword: 'NewPassword456',
      });
    expect(changePassRes.status).toBe(200);

    await agentA.post('/api/auth/logout').set('X-CSRF-Token', csrfA).expect(200);

    const relogin = await agentA
      .post('/api/auth/login')
      .set('X-CSRF-Token', csrfA)
      .send({ email: 'usera@example.com', password: 'NewPassword456' });
    expect(relogin.status).toBe(200);
  });
});
