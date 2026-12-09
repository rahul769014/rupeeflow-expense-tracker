import 'dotenv/config';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import app from '../src/app.js';
import { disconnectDB } from '../src/config/db.js';
import Payment from '../src/models/Payment.js';
import User from '../src/models/User.js';
import {
  computeRazorpaySignature,
  setOrderCreatorForTest,
} from '../src/services/paymentService.js';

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

  const refreshedCsrfRes = await agent.get('/api/auth/csrf-token');

  return {
    agent,
    csrfToken: refreshedCsrfRes.body.data.csrfToken,
    user: regRes.body.data.user,
  };
}

describe('Razorpay payment validation & auth guards', () => {
  const prevJwtSecret = process.env.JWT_SECRET;

  beforeAll(() => {
    process.env.JWT_SECRET =
      process.env.JWT_SECRET || 'test_jwt_secret_for_payment_validation_123456';
  });

  afterAll(() => {
    if (prevJwtSecret !== undefined) process.env.JWT_SECRET = prevJwtSecret;
    else delete process.env.JWT_SECRET;
  });

  it('rejects unauthenticated requests to payment endpoints with 401', async () => {
    await request(app).post('/api/payments/create-order').send({}).expect(401);
    await request(app).post('/api/payments/verify').send({}).expect(401);
  });
});

describe.skipIf(!hasTestDb)('Razorpay Pro upgrade integration flows (rupeeflow_test)', () => {
  const prevJwtSecret = process.env.JWT_SECRET;
  const prevKeyId = process.env.RAZORPAY_KEY_ID;
  const prevKeySecret = process.env.RAZORPAY_KEY_SECRET;

  const TEST_KEY_ID = 'rzp_test_unit_key_123';
  const TEST_KEY_SECRET = 'unit_test_razorpay_secret_456';

  beforeAll(async () => {
    process.env.JWT_SECRET =
      process.env.JWT_SECRET || 'test_jwt_secret_for_payment_integration_123456';
    process.env.RAZORPAY_KEY_ID = TEST_KEY_ID;
    process.env.RAZORPAY_KEY_SECRET = TEST_KEY_SECRET;

    await mongoose.connect(testMongoUri, { serverSelectionTimeoutMS: 10000 });
    if (mongoose.connection.name !== 'rupeeflow_test') {
      throw new Error(`Refusing to run integration tests on non-test DB: ${mongoose.connection.name}`);
    }
  });

  beforeEach(async () => {
    await Promise.all([User.deleteMany({}), Payment.deleteMany({})]);
    setOrderCreatorForTest(async ({ amount, currency, receipt }) => ({
      id: `order_test_${Date.now()}`,
      amount,
      currency,
      receipt,
      status: 'created',
    }));
  });

  afterAll(async () => {
    setOrderCreatorForTest(null);
    if (mongoose.connection.readyState === 1 && mongoose.connection.name === 'rupeeflow_test') {
      await Promise.all([User.deleteMany({}), Payment.deleteMany({})]);
    }
    await disconnectDB();

    if (prevJwtSecret !== undefined) process.env.JWT_SECRET = prevJwtSecret;
    else delete process.env.JWT_SECRET;

    if (prevKeyId !== undefined) process.env.RAZORPAY_KEY_ID = prevKeyId;
    else delete process.env.RAZORPAY_KEY_ID;

    if (prevKeySecret !== undefined) process.env.RAZORPAY_KEY_SECRET = prevKeySecret;
    else delete process.env.RAZORPAY_KEY_SECRET;
  });

  it('creates a ₹199 Razorpay order, rejects tampered signatures (400), isolates users (404), and upgrades isPro on valid verification', async () => {
    const { agent: agentA, csrfToken: csrfA, user: userA } = await registerAgent(
      'Arjun Pro',
      'arjun.pro@example.com'
    );
    const { agent: agentB, csrfToken: csrfB } = await registerAgent(
      'Other User',
      'other.pro@example.com'
    );

    expect(userA.isPro).toBe(false);

    // Missing CSRF rejected with 403
    await agentA.post('/api/payments/create-order').send({}).expect(403);

    // Create order
    const orderRes = await agentA
      .post('/api/payments/create-order')
      .set('X-CSRF-Token', csrfA)
      .send({})
      .expect(201);

    expect(orderRes.body.data).toMatchObject({
      amount: 19900,
      currency: 'INR',
      keyId: TEST_KEY_ID,
    });
    const { orderId } = orderRes.body.data;
    expect(typeof orderId).toBe('string');

    const createdPayment = await Payment.findOne({ razorpayOrderId: orderId });
    expect(createdPayment).not.toBeNull();
    expect(createdPayment.status).toBe('created');
    expect(String(createdPayment.userId)).toBe(userA.id);

    // User B cannot verify User A's order (404)
    const fakePayId = 'pay_test_999';
    const validSig = computeRazorpaySignature(orderId, fakePayId, TEST_KEY_SECRET);
    await agentB
      .post('/api/payments/verify')
      .set('X-CSRF-Token', csrfB)
      .send({
        razorpay_order_id: orderId,
        razorpay_payment_id: fakePayId,
        razorpay_signature: validSig,
      })
      .expect(404);

    // Tampered signature rejected with 400 and keeps isPro = false
    const badVerifyRes = await agentA
      .post('/api/payments/verify')
      .set('X-CSRF-Token', csrfA)
      .send({
        razorpay_order_id: orderId,
        razorpay_payment_id: fakePayId,
        razorpay_signature: '0'.repeat(64),
      })
      .expect(400);

    expect(badVerifyRes.body.success).toBe(false);
    const failedPayment = await Payment.findOne({ razorpayOrderId: orderId });
    expect(failedPayment.status).toBe('failed');
    const unupgradedUser = await User.findOne({ _id: userA.id });
    expect(unupgradedUser.isPro).toBe(false);

    // Valid signature verifies payment, upgrades User A to Pro, and reflects in /me
    const verifyRes = await agentA
      .post('/api/payments/verify')
      .set('X-CSRF-Token', csrfA)
      .send({
        razorpay_order_id: orderId,
        razorpay_payment_id: fakePayId,
        razorpay_signature: validSig,
      })
      .expect(200);

    expect(verifyRes.body.data.user.isPro).toBe(true);
    expect(verifyRes.body.data.user.proUpgradedAt).toBeTruthy();

    const paidPayment = await Payment.findOne({ razorpayOrderId: orderId });
    expect(paidPayment.status).toBe('paid');
    expect(paidPayment.razorpayPaymentId).toBe(fakePayId);

    const meRes = await agentA.get('/api/auth/me').expect(200);
    expect(meRes.body.data.user.isPro).toBe(true);

    // Duplicate upgrade prevented with 409
    await agentA
      .post('/api/payments/create-order')
      .set('X-CSRF-Token', csrfA)
      .send({})
      .expect(409);
  });
});
