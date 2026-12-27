import { loginTestUser } from './authTestSession.js';

import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import app from '../src/app.js';
import { disconnectDB } from '../src/config/db.js';
import Payment from '../src/models/Payment.js';
import User from '../src/models/User.js';
import {
  computeRazorpaySignature,
  setOrderPaymentsFetcherForTest,
  setOrderCreatorForTest,
  setPaymentFetcherForTest,
} from '../src/services/paymentService.js';

function getIsolatedTestMongoUri() {
  const uri = process.env.PAYMENT_TEST_MONGO_URI || '';
  return /^mongodb:\/\/127\.0\.0\.1:27028\/rupeeflow_test\?replicaSet=paymentTest$/.test(uri) ? uri : '';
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
    await request(app).get('/api/payments/history').expect(401);
    await request(app).post('/api/payments/create-order').send({}).expect(401);
    await request(app).post('/api/payments/verify').send({}).expect(401);
  });
});

describe.skipIf(!hasTestDb)('Razorpay Pro upgrade integration flows (rupeeflow_test)', () => {
  const prevJwtSecret = process.env.JWT_SECRET;
  const prevKeyId = process.env.RAZORPAY_KEY_ID;
  const prevKeySecret = process.env.RAZORPAY_KEY_SECRET;

  const TEST_KEY_ID = 'rzp_test_local_fixture';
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
    setPaymentFetcherForTest(async (id, orderId) => ({ id, order_id: orderId, amount: 19900, currency: 'INR', status: 'captured' }));
    setOrderPaymentsFetcherForTest(async (orderId) => ({
      order: { id: orderId, amount: 19900, currency: 'INR', status: 'created' },
      payments: [],
    }));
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
    setPaymentFetcherForTest(null);
    setOrderPaymentsFetcherForTest(null);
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
    expect(failedPayment.status).toBe('created');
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
    expect(verifyRes.body.data.user.isProExpired).toBe(false);
    expect(verifyRes.body.data.user.proUpgradedAt).toBeTruthy();
    expect(verifyRes.body.data.user.proExpiresAt).toBeTruthy();
    expect(verifyRes.body.data.user.daysRemaining).toBe(30);

    const paidPayment = await Payment.findOne({ razorpayOrderId: orderId });
    expect(paidPayment.status).toBe('paid');
    expect(paidPayment.razorpayPaymentId).toBe(fakePayId);

    const meRes = await agentA.get('/api/auth/me').expect(200);
    expect(meRes.body.data.user.isPro).toBe(true);
    expect(meRes.body.data.user.daysRemaining).toBe(30);

    const historyRes = await agentA.get('/api/payments/history').expect(200);
    expect(historyRes.body.data.daysRemaining).toBe(30);
    expect(historyRes.body.data.membershipExpiresAt).toBe(meRes.body.data.user.proExpiresAt);

    // Extending an active Pro plan creates a renewal order and adds +30 days
    const extendOrderRes = await agentA
      .post('/api/payments/create-order')
      .set('X-CSRF-Token', csrfA)
      .send({})
      .expect(201);
    const extendPayId = 'pay_extend_123';
    const extendSig = computeRazorpaySignature(
      extendOrderRes.body.data.orderId,
      extendPayId,
      TEST_KEY_SECRET
    );
    const extendVerifyRes = await agentA
      .post('/api/payments/verify')
      .set('X-CSRF-Token', csrfA)
      .send({
        razorpay_order_id: extendOrderRes.body.data.orderId,
        razorpay_payment_id: extendPayId,
        razorpay_signature: extendSig,
      })
      .expect(200);

    expect(extendVerifyRes.body.data.user.isPro).toBe(true);
    expect(extendVerifyRes.body.data.user.daysRemaining).toBeGreaterThanOrEqual(59);
  });

  it('auto-expires past proExpiresAt on /api/auth/me and allows purchasing a 30-day renewal', async () => {
    const { agent, csrfToken, user } = await registerAgent(
      'Expired Pro User',
      'expired.pro@example.com'
    );

    const pastExpiry = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);
    const pastUpgradedAt = new Date(Date.now() - 32 * 24 * 60 * 60 * 1000);
    await User.findOneAndUpdate(
      { _id: user.id },
      { $set: { isPro: true, proUpgradedAt: pastUpgradedAt, proExpiresAt: pastExpiry } }
    );

    const meExpiredRes = await agent.get('/api/auth/me').expect(200);
    expect(meExpiredRes.body.data.user.isPro).toBe(false);
    expect(meExpiredRes.body.data.user.isProExpired).toBe(true);
    expect(meExpiredRes.body.data.user.daysRemaining).toBe(0);

    const dbUserAfterExpire = await User.findOne({ _id: user.id });
    expect(dbUserAfterExpire.isPro).toBe(false);

    // Expired user can purchase a renewal order and restore 30-day Pro status
    const renewOrderRes = await agent
      .post('/api/payments/create-order')
      .set('X-CSRF-Token', csrfToken)
      .send({})
      .expect(201);

    const renewPayId = 'pay_renew_789';
    const renewSig = computeRazorpaySignature(
      renewOrderRes.body.data.orderId,
      renewPayId,
      TEST_KEY_SECRET
    );

    const renewVerifyRes = await agent
      .post('/api/payments/verify')
      .set('X-CSRF-Token', csrfToken)
      .send({
        razorpay_order_id: renewOrderRes.body.data.orderId,
        razorpay_payment_id: renewPayId,
        razorpay_signature: renewSig,
      })
      .expect(200);

    expect(renewVerifyRes.body.data.user.isPro).toBe(true);
    expect(renewVerifyRes.body.data.user.isProExpired).toBe(false);
    expect(renewVerifyRes.body.data.user.daysRemaining).toBe(30);
    expect(new Date(renewVerifyRes.body.data.user.proExpiresAt).getTime()).toBeGreaterThan(
      Date.now() + 29 * 24 * 60 * 60 * 1000
    );
  });

  it('lists authenticated user payment history in reverse chronological order and isolates other users', async () => {
    const { agent: agentA, user: userA } = await registerAgent(
      'History User A',
      'history.a@example.com'
    );
    const { agent: agentB, user: userB } = await registerAgent(
      'History User B',
      'history.b@example.com'
    );

    const olderDate = new Date('2026-12-01T10:00:00.000Z');
    const newerDate = new Date('2026-12-09T10:00:00.000Z');

    await Payment.collection.insertMany([
      {
        userId: new mongoose.Types.ObjectId(userA.id),
        razorpayOrderId: 'order_a_old',
        razorpayPaymentId: null,
        amount: 19900,
        currency: 'INR',
        receipt: 'rcpt_a_1',
        status: 'failed',
        createdAt: olderDate,
        updatedAt: olderDate,
      },
      {
        userId: new mongoose.Types.ObjectId(userA.id),
        razorpayOrderId: 'order_a_new',
        razorpayPaymentId: 'pay_a_new',
        amount: 19900,
        currency: 'INR',
        receipt: 'rcpt_a_2',
        status: 'paid',
        createdAt: newerDate,
        updatedAt: newerDate,
      },
      {
        userId: new mongoose.Types.ObjectId(userB.id),
        razorpayOrderId: 'order_b_1',
        razorpayPaymentId: 'pay_b_1',
        amount: 19900,
        currency: 'INR',
        receipt: 'rcpt_b_1',
        status: 'paid',
        createdAt: newerDate,
        updatedAt: newerDate,
      },
    ]);

    const historyARes = await agentA.get('/api/payments/history').expect(200);
    expect(historyARes.body.data.payments).toHaveLength(2);
    expect(historyARes.body.data.payments[0]).toMatchObject({
      razorpayOrderId: 'order_a_new',
      razorpayPaymentId: 'pay_a_new',
      amount: 19900,
      currency: 'INR',
      status: 'paid',
    });
    expect(historyARes.body.data.payments[1]).toMatchObject({
      razorpayOrderId: 'order_a_old',
      razorpayPaymentId: null,
      status: 'failed',
    });

    const historyBRes = await agentB.get('/api/payments/history').expect(200);
    expect(historyBRes.body.data.payments).toHaveLength(1);
    expect(historyBRes.body.data.payments[0].razorpayOrderId).toBe('order_b_1');
  });

  it('reconciles pending, failed, cancelled and captured attempts without duplicate membership fulfillment', async () => {
    const { agent, csrfToken, user } = await registerAgent('Reconcile User', 'reconcile@example.com');
    const orderRes = await agent.post('/api/payments/create-order').set('X-CSRF-Token', csrfToken).send({}).expect(201);
    const orderId = orderRes.body.data.orderId;
    let gatewayPayments = [];
    let gatewayOrderStatus = 'created';
    setOrderPaymentsFetcherForTest(async (requestedOrderId) => ({
      order: { id: requestedOrderId, amount: 19900, currency: 'INR', status: gatewayOrderStatus },
      payments: gatewayPayments,
    }));

    await agent.post(`/api/payments/${orderId}/reconcile`).set('X-CSRF-Token', csrfToken).send({}).expect(200)
      .expect(({ body }) => expect(body.data).toMatchObject({ status: 'pending', receiptAvailable: false }));
    expect((await User.findOne({ _id: user.id })).isPro).toBe(false);

    gatewayPayments = [{ id: 'pay_failed_fixture', order_id: orderId, amount: 19900, currency: 'INR', status: 'failed', method: 'upi' }];
    gatewayOrderStatus = 'attempted';
    await agent.post(`/api/payments/${orderId}/reconcile`).set('X-CSRF-Token', csrfToken).send({}).expect(200)
      .expect(({ body }) => expect(body.data.status).toBe('failed'));

    gatewayOrderStatus = 'paid';
    await agent.post(`/api/payments/${orderId}/reconcile`).set('X-CSRF-Token', csrfToken).send({}).expect(200)
      .expect(({ body }) => expect(body.data.status).toBe('pending'));

    gatewayPayments = [];
    gatewayOrderStatus = 'created';
    await agent.post(`/api/payments/${orderId}/reconcile`).set('X-CSRF-Token', csrfToken).send({ checkoutClosed: true }).expect(200)
      .expect(({ body }) => expect(body.data.status).toBe('cancelled'));

    const paymentId = 'pay_captured_fixture';
    gatewayPayments = [{ id: paymentId, order_id: orderId, amount: 19900, currency: 'INR', status: 'captured', captured: true, method: 'card' }];
    gatewayOrderStatus = 'paid';
    const paid = await agent.post(`/api/payments/${orderId}/reconcile`).set('X-CSRF-Token', csrfToken).send({}).expect(200);
    expect(paid.body.data).toMatchObject({ status: 'paid', paymentId, receiptAvailable: true });
    const expiry = new Date(paid.body.data.user.proExpiresAt).getTime();
    const repeated = await agent.post(`/api/payments/${orderId}/reconcile`).set('X-CSRF-Token', csrfToken).send({}).expect(200);
    expect(new Date(repeated.body.data.user.proExpiresAt).getTime()).toBe(expiry);
    expect((await Payment.findOne({ razorpayOrderId: orderId })).verifiedAt).toBeTruthy();

    const history = await agent.get('/api/payments/history').expect(200);
    expect(history.body.data.payments[0]).toMatchObject({ status: 'paid', receiptAvailable: true, paymentMethod: 'card', isDemo: true });
    expect(history.body.data.payments[0].verifiedAt).toBeTruthy();
  });

  it('protects reconciliation with authentication, CSRF and payment ownership and fails closed on gateway errors', async () => {
    const { agent: owner, csrfToken: ownerCsrf } = await registerAgent('Reconcile Owner', 'reconcile.owner@example.com');
    const { agent: other, csrfToken: otherCsrf } = await registerAgent('Reconcile Other', 'reconcile.other@example.com');
    const orderRes = await owner.post('/api/payments/create-order').set('X-CSRF-Token', ownerCsrf).send({}).expect(201);
    const path = `/api/payments/${orderRes.body.data.orderId}/reconcile`;
    await request(app).post(path).send({}).expect(401);
    await owner.post(path).send({}).expect(403);
    await other.post(path).set('X-CSRF-Token', otherCsrf).send({}).expect(404);
    setOrderPaymentsFetcherForTest(async () => { throw new Error('mock provider unavailable'); });
    await owner.post(path).set('X-CSRF-Token', ownerCsrf).send({}).expect(503);
    expect((await Payment.findOne({ razorpayOrderId: orderRes.body.data.orderId })).status).toBe('created');
  });
});
