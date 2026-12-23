import express from 'express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import app from '../src/app.js';
import { getAuthCookieOptions, getCsrfCookieOptions } from '../src/config/cookies.js';
import { getEnv, validateRequiredEnv } from '../src/config/env.js';
import { createAuthRateLimiter } from '../src/middleware/rateLimitMiddleware.js';

describe('Security, validation, CSRF, rate-limit, and error handling', () => {
  const prevJwtSecret = process.env.JWT_SECRET;
  const prevMongoUri = process.env.MONGO_URI;

  beforeAll(() => {
    process.env.JWT_SECRET = 'test_jwt_secret_for_offline_security_suite_123456';
  });

  afterAll(() => {
    if (prevJwtSecret !== undefined) process.env.JWT_SECRET = prevJwtSecret;
    else delete process.env.JWT_SECRET;

    if (prevMongoUri !== undefined) process.env.MONGO_URI = prevMongoUri;
    else delete process.env.MONGO_URI;
  });

  it('fails fast in validateRequiredEnv when MONGO_URI or JWT_SECRET is missing', () => {
    delete process.env.MONGO_URI;
    delete process.env.JWT_SECRET;
    expect(() => validateRequiredEnv()).toThrow('MONGO_URI, JWT_SECRET');

    process.env.JWT_SECRET = 'test_jwt_secret_for_offline_security_suite_123456';
  });

  it('issues readable csrfToken cookie via GET /api/auth/csrf-token and /api/auth/csrf', async () => {
    const res = await request(app).get('/api/auth/csrf-token');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(typeof res.body.data.csrfToken).toBe('string');
    expect(res.body.data.csrfToken.length).toBeGreaterThanOrEqual(32);

    const setCookieHeader = res.headers['set-cookie']?.join(';') || '';
    expect(setCookieHeader).toContain('csrfToken=');
    expect(setCookieHeader).not.toContain('csrfToken=' + res.body.data.csrfToken + '; HttpOnly');

    const aliasRes = await request(app).get('/api/auth/csrf');
    expect(aliasRes.status).toBe(200);
    expect(typeof aliasRes.body.data.csrfToken).toBe('string');
  });

  it('rejects state-changing requests missing or mismatching CSRF token or Origin with 403', async () => {
    const missingRes = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Arjun', email: 'a@test.com', password: 'Password1', confirmPassword: 'Password1' });
    expect(missingRes.status).toBe(403);

    const csrfRes = await request(app).get('/api/auth/csrf-token');
    const cookie = csrfRes.headers['set-cookie'];

    const mismatchRes = await request(app)
      .post('/api/auth/register')
      .set('Cookie', cookie)
      .set('X-CSRF-Token', 'wrong-token')
      .send({ name: 'Arjun', email: 'a@test.com', password: 'Password1', confirmPassword: 'Password1' });
    expect(mismatchRes.status).toBe(403);

    const badOriginRes = await request(app)
      .post('/api/auth/register')
      .set('Cookie', cookie)
      .set('X-CSRF-Token', csrfRes.body.data.csrfToken)
      .set('Origin', 'https://malicious.example.com')
      .send({ name: 'Arjun', email: 'a@test.com', password: 'Password1', confirmPassword: 'Password1' });
    expect(badOriginRes.status).toBe(403);
  });

  it('enforces registration password rules including 72 UTF-8 byte limit and confirmPassword', async () => {
    const csrfRes = await request(app).get('/api/auth/csrf-token');
    const cookie = csrfRes.headers['set-cookie'];
    const token = csrfRes.body.data.csrfToken;

    const mismatchPassRes = await request(app)
      .post('/api/auth/register')
      .set('Cookie', cookie)
      .set('X-CSRF-Token', token)
      .send({
        name: 'Arjun Mehta',
        email: 'arjun@example.com',
        password: 'Password1',
        confirmPassword: 'Password2',
      });
    expect(mismatchPassRes.status).toBe(400);
    expect(mismatchPassRes.body.success).toBe(false);

    // 18 emojis * 4 bytes + 2 ASCII chars = 74 UTF-8 bytes (> 72 bytes despite 38 UTF-16 chars)
    const over72BytePassword = 'a1' + '🔥'.repeat(18);
    expect(over72BytePassword.length).toBe(38);
    expect(Buffer.byteLength(over72BytePassword, 'utf8')).toBe(74);

    const overBytesRes = await request(app)
      .post('/api/auth/register')
      .set('Cookie', cookie)
      .set('X-CSRF-Token', token)
      .send({
        name: 'Arjun Mehta',
        email: 'arjun@example.com',
        password: over72BytePassword,
        confirmPassword: over72BytePassword,
      });
    expect(overBytesRes.status).toBe(400);
    expect(overBytesRes.body.errors.some((e) => e.message.includes('72 UTF-8 bytes'))).toBe(true);
  });

  it('blocks unauthenticated and tampered-JWT access to protected routes with 401', async () => {
    const meRes = await request(app).get('/api/auth/me');
    expect(meRes.status).toBe(401);

    const profileRes = await request(app)
      .patch('/api/users/profile')
      .send({ name: 'Hacker' });
    expect(profileRes.status).toBe(401);

    const tamperedRes = await request(app)
      .get('/api/auth/me')
      .set('Cookie', ['token=invalid.jwt.token']);
    expect(tamperedRes.status).toBe(401);
  });

  it('enforces auth rate limiting returning 429', async () => {
    const limitedApp = express();
    limitedApp.post('/test-auth', createAuthRateLimiter({ max: 2 }), (_req, res) => {
      res.status(200).json({ success: true });
    });

    await request(limitedApp).post('/test-auth').expect(200);
    await request(limitedApp).post('/test-auth').expect(200);
    const third = await request(limitedApp).post('/test-auth');

    expect(third.status).toBe(429);
    expect(third.body).toEqual({
      success: false,
      message: 'Too many authentication attempts. Please try again later.',
    });
  });

  it('returns 404 JSON on unknown API routes', async () => {
    const res = await request(app).get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ success: false, message: 'Route not found' });
  });

  it('enables trust proxy and enforces production cookie and CLIENT_URL normalization', () => {
    // The test runtime has no explicit TRUST_PROXY topology; it must not inherit
    // the former unconditional one-hop production trust.
    expect(app.get('trust proxy')).toBe(false);

    const prevNodeEnv = process.env.NODE_ENV;
    const prevClientUrl = process.env.CLIENT_URL;
    const prevSameSite = process.env.COOKIE_SAME_SITE;

    try {
      process.env.NODE_ENV = 'production';
      process.env.CLIENT_URL = 'https://rupeeflow.vercel.app///';
      process.env.COOKIE_SAME_SITE = 'lax';

      const env = getEnv();
      expect(env.clientUrl).toBe('https://rupeeflow.vercel.app');
      expect(env.cookieSameSite).toBe('none');
      expect(getAuthCookieOptions()).toMatchObject({
        httpOnly: true,
        secure: true,
        sameSite: 'none',
      });
      expect(getCsrfCookieOptions()).toMatchObject({
        httpOnly: false,
        secure: true,
        sameSite: 'none',
      });

      process.env.NODE_ENV = 'development';
      process.env.COOKIE_SAME_SITE = 'lax';
      expect(getAuthCookieOptions()).toMatchObject({
        httpOnly: true,
        secure: false,
        sameSite: 'lax',
      });
      expect(getCsrfCookieOptions()).toMatchObject({
        httpOnly: false,
        secure: false,
        sameSite: 'lax',
      });
    } finally {
      if (prevNodeEnv !== undefined) process.env.NODE_ENV = prevNodeEnv;
      else delete process.env.NODE_ENV;

      if (prevClientUrl !== undefined) process.env.CLIENT_URL = prevClientUrl;
      else delete process.env.CLIENT_URL;

      if (prevSameSite !== undefined) process.env.COOKIE_SAME_SITE = prevSameSite;
      else delete process.env.COOKIE_SAME_SITE;
    }
  });
});
