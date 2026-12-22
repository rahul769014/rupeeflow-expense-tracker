import crypto from 'node:crypto';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import app from '../src/app.js';
import Payment from '../src/models/Payment.js';
import User from '../src/models/User.js';
import { signAccessToken } from '../src/utils/jwt.js';
import {
  computeRazorpaySignature,
  listUserPayments,
  reconcileProPayment,
  setOrderPaymentsFetcherForTest,
  setPaymentFetcherForTest,
  verifyProPayment,
} from '../src/services/paymentService.js';

import { PRO_DURATION_MS } from '../src/services/userService.js';

const uri = process.env.PAYMENT_TEST_MONGO_URI;
const safe = process.env.NODE_ENV === 'test' && uri === 'mongodb://127.0.0.1:27028/rupeeflow_test?replicaSet=paymentTest';
const secret = crypto.randomBytes(32).toString('hex');
let owner, other;
const paymentId = 'pay_fixture';
const orderId = 'order_fixture';
const captured = (id, order) => ({ id, order_id: order, amount: 19900, currency: 'INR', status: 'captured' });
const payload = (order = orderId, id = paymentId) => ({
  razorpay_order_id: order, razorpay_payment_id: id,
  razorpay_signature: computeRazorpaySignature(order, id, secret),
});

describe.skipIf(!safe)('atomic payment fulfillment on isolated replica set', () => {
  const previous = { id: process.env.RAZORPAY_KEY_ID, key: process.env.RAZORPAY_KEY_SECRET, jwt: process.env.JWT_SECRET };
  beforeAll(async () => {
    process.env.RAZORPAY_KEY_ID = 'rzp_test_fixture';
    process.env.RAZORPAY_KEY_SECRET = secret;
    process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');
    await mongoose.connect(uri);
    if (mongoose.connection.name !== 'rupeeflow_test') throw Error('Unsafe test database');
    await Payment.init();
  });
  beforeEach(async () => {
    await Promise.all([Payment.deleteMany({}), User.deleteMany({})]);
    owner = await User.create({ name: 'Fixture Owner', email: 'owner@example.test', passwordHash: 'fixture' });
    other = await User.create({ name: 'Fixture Other', email: 'other@example.test', passwordHash: 'fixture' });
    await Payment.create({ userId: owner._id, razorpayOrderId: orderId, amount: 19900, currency: 'INR', receipt: 'fixture' });
    setPaymentFetcherForTest(async (id, order) => captured(id, order));
  });
  afterAll(async () => {
    setPaymentFetcherForTest(null);
    setOrderPaymentsFetcherForTest(null);
    vi.restoreAllMocks();
    for (const [key, value] of [['RAZORPAY_KEY_ID', previous.id], ['RAZORPAY_KEY_SECRET', previous.key], ['JWT_SECRET', previous.jwt]]) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
    await mongoose.disconnect();
  });
  it('fulfills a valid captured payment and preserves renewal on a distinct order', async () => {
    const first = await verifyProPayment(owner.id, payload());
    expect(first.user.isPro).toBe(true);
    const firstExpiry = new Date(first.user.proExpiresAt).getTime();
    await Payment.create({ userId: owner._id, razorpayOrderId: 'order_2', amount: 19900, currency: 'INR', receipt: 'fixture2' });
    const second = await verifyProPayment(owner.id, payload('order_2', 'pay_2'));
    expect(new Date(second.user.proExpiresAt).getTime()).toBe(firstExpiry + PRO_DURATION_MS);
  });
  it('exposes a legacy paid record as receipt eligible without inventing method or extending membership', async () => {
    await Payment.updateOne(
      { razorpayOrderId: orderId },
      { $set: { status: 'paid', razorpayPaymentId: 'pay_legacy' }, $unset: { verifiedAt: 1, paymentMethod: 1 } },
      { timestamps: false }
    );
    const beforeUser = await User.findById(owner._id).lean();
    const stored = await Payment.findOne({ razorpayOrderId: orderId }).lean();

    const history = await listUserPayments(owner.id);
    const legacy = history.payments.find((payment) => payment.razorpayOrderId === orderId);

    expect(legacy).toMatchObject({
      status: 'paid',
      verifiedAt: stored.updatedAt,
      paymentMethod: null,
      receiptAvailable: true,
    });
    const afterUser = await User.findById(owner._id).lean();
    expect(afterUser.proExpiresAt).toEqual(beforeUser.proExpiresAt);
    expect(afterUser.isPro).toBe(beforeUser.isPro);
  });
  it('rejects invalid signatures without poisoning the order or downgrading paid state', async () => {
    const bad = { ...payload(), razorpay_signature: '0'.repeat(64) };
    await expect(verifyProPayment(owner.id, bad)).rejects.toMatchObject({ statusCode: 400 });
    await verifyProPayment(owner.id, payload());
    await expect(verifyProPayment(owner.id, bad)).rejects.toMatchObject({ statusCode: 400 });
    expect((await Payment.findOne({ razorpayOrderId: orderId })).status).toBe('paid');
  });
  it.each([
    ['amount', { amount: 1 }], ['currency', { currency: 'USD' }],
    ['status', { status: 'refunded' }], ['order', { order_id: 'other_order' }],
    ['payment id', { id: 'other_payment' }],
  ])('rejects mismatched gateway %s', async (_, mismatch) => {
    setPaymentFetcherForTest(async (id, order) => ({ ...captured(id, order), ...mismatch }));
    await expect(verifyProPayment(owner.id, payload())).rejects.toMatchObject({ statusCode: 400 });
    expect((await User.findOne({ _id: owner._id })).isPro).toBe(false);
    expect((await Payment.findOne({ razorpayOrderId: orderId })).status).toBe('created');
  });
  it('rejects a tampered stored order and gateway failures', async () => {
    setPaymentFetcherForTest(async () => { throw Error('gateway unavailable'); });
    await expect(verifyProPayment(owner.id, payload())).rejects.toMatchObject({ statusCode: 503 });
    await Payment.updateOne({ razorpayOrderId: orderId }, { amount: 1 });
    await expect(verifyProPayment(owner.id, payload())).rejects.toMatchObject({ statusCode: 400 });
  });
  it('records pending and failed gateway attempts without granting membership', async () => {
    setPaymentFetcherForTest(async (id, order) => ({ ...captured(id, order), status: 'authorized' }));
    const pending = await verifyProPayment(owner.id, payload());
    expect(pending.status).toBe('pending');
    setPaymentFetcherForTest(async (id, order) => ({ ...captured(id, order), status: 'failed' }));
    const failed = await verifyProPayment(owner.id, payload());
    expect(failed.status).toBe('failed');
    expect((await User.findOne({ _id: owner._id })).isPro).toBe(false);
    expect((await Payment.findOne({ razorpayOrderId: orderId })).status).toBe('failed');
  });
  it('rejects unauthenticated, CSRF-less and cross-user requests', async () => {
    await request(app).post('/api/payments/verify').send(payload()).expect(401);
    const token = signAccessToken(other.id);
    await request(app).post('/api/payments/verify').set('Cookie', 'token=' + token).send(payload()).expect(403);
    await request(app).post('/api/payments/verify').set('Cookie', ['token=' + token, 'csrfToken=fixture'])
      .set('X-CSRF-Token', 'fixture').send(payload()).expect(404);
    expect((await User.findOne({ _id: owner._id })).isPro).toBe(false);
  });
  it('returns the same expiry for repeated verification', async () => {
    const first = await verifyProPayment(owner.id, payload());
    const again = await verifyProPayment(owner.id, payload());
    expect(again.user.proExpiresAt.getTime()).toBe(first.user.proExpiresAt.getTime());
  });
  it('fulfills concurrent requests for one order only once', async () => {
    const results = await Promise.all(Array.from({ length: 8 }, () => verifyProPayment(owner.id, payload())));
    expect(new Set(results.map(r => r.user.proExpiresAt.getTime())).size).toBe(1);
    const user = await User.findOne({ _id: owner._id });
    expect(user.proExpiresAt.getTime() - user.proUpgradedAt.getTime()).toBe(PRO_DURATION_MS);
    expect(await Payment.countDocuments({ status: 'paid' })).toBe(1);
  });
  it('fulfills concurrent verification and reconciliation for one capture exactly once', async () => {
    setOrderPaymentsFetcherForTest(async (requestedOrderId) => ({
      order: { id: requestedOrderId, amount: 19900, currency: 'INR', status: 'paid' },
      payments: [captured(paymentId, requestedOrderId)],
    }));
    const results = await Promise.all([
      verifyProPayment(owner.id, payload()),
      ...Array.from({ length: 6 }, () => reconcileProPayment(owner.id, orderId)),
    ]);
    expect(results.every((result) => result.status === 'paid')).toBe(true);
    const user = await User.findOne({ _id: owner._id });
    expect(user.proExpiresAt.getTime() - user.proUpgradedAt.getTime()).toBe(PRO_DURATION_MS);
    expect(await Payment.countDocuments({ status: 'paid' })).toBe(1);
  });
  it('preserves both distinct simultaneous renewals', async () => {
    await Payment.create({ userId: owner._id, razorpayOrderId: 'order_2', amount: 19900, currency: 'INR', receipt: 'fixture2' });
    const results = await Promise.all([verifyProPayment(owner.id, payload()), verifyProPayment(owner.id, payload('order_2', 'pay_2'))]);
    const user = await User.findOne({ _id: owner._id });
    const expiries = results.map(r => r.user.proExpiresAt.getTime()).sort((a, b) => a - b);
    expect(expiries[1] - expiries[0]).toBe(PRO_DURATION_MS);
    expect(user.proExpiresAt.getTime()).toBe(expiries[1]);
  });
  it('fails closed when MongoDB lacks transaction support', async () => {
    const spy = vi.spyOn(mongoose.connection.db, 'admin').mockReturnValue({ command: async () => ({}) });
    try {
      await expect(verifyProPayment(owner.id, payload())).rejects.toMatchObject({ statusCode: 503 });
    } finally { spy.mockRestore(); }
    expect((await User.findOne({ _id: owner._id })).isPro).toBe(false);
    expect((await Payment.findOne({ razorpayOrderId: orderId })).status).toBe('created');
  });
  it('rolls back entitlement if saving payment fails', async () => {
    const spy = vi.spyOn(Payment.prototype, 'save').mockRejectedValueOnce(Error('fixture failure'));
    await expect(verifyProPayment(owner.id, payload())).rejects.toThrow('fixture failure');
    spy.mockRestore();
    expect((await User.findOne({ _id: owner._id })).isPro).toBe(false);
    expect((await Payment.findOne({ razorpayOrderId: orderId })).status).toBe('created');
    expect((await verifyProPayment(owner.id, payload())).user.isPro).toBe(true);
  });
});
