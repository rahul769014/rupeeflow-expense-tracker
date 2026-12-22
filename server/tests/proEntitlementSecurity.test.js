import mongoose from 'mongoose';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { disconnectDB } from '../src/config/db.js';
import Payment from '../src/models/Payment.js';
import User from '../src/models/User.js';
import { AI_DAILY_RESPONSE_LIMITS, getResolvedAiEntitlement } from '../src/services/aiEntitlementService.js';
import { PRO_DURATION_MS, computeProSubscriptionState, resolveProSubscriptionState, toUserDto } from '../src/services/userService.js';

const uri = process.env.PAYMENT_TEST_MONGO_URI || '';
const isolated = process.env.NODE_ENV === 'test' && uri === 'mongodb://127.0.0.1:27028/rupeeflow_test?replicaSet=paymentTest';

describe.skipIf(!isolated)('legacy Pro entitlement is finite and read-only', () => {
  beforeAll(async () => {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
    if (mongoose.connection.name !== 'rupeeflow_test') throw Error('Refusing non-test database');
  });
  afterAll(async () => { await disconnectDB(); });

  it('preserves a recent verified paid legacy member for one finite 30-day period', async () => {
    const email = `legacy-paid-${randomUUID()}@example.invalid`;
    const user = await User.create({ name: 'Synthetic Legacy', email, passwordHash: 'synthetic-test-hash', isPro: true });
    const paidAt = new Date(Date.now() - 5 * 86400000);
    await Payment.create({ userId: user._id, razorpayOrderId: `order_${randomUUID()}`, amount: 19900,
      currency: 'INR', receipt: `test-${randomUUID()}`, status: 'paid', verifiedAt: paidAt });
    const state = await resolveProSubscriptionState(user);
    const dto = await toUserDto(user);
    const entitlement = await getResolvedAiEntitlement(user, new Date(), true);
    expect(state.isPro).toBe(true);
    expect(state.proExpiresAt.getTime()).toBe(paidAt.getTime() + PRO_DURATION_MS);
    expect(dto.isPro).toBe(true);
    expect(entitlement.plan).toBe('pro');
    expect(entitlement.dailyAiResponseLimit).toBe(AI_DAILY_RESPONSE_LIMITS.pro);
    const stored = await User.findOne({ _id: user._id }).lean();
    expect(stored.isPro).toBe(true);
    expect(stored.proUpgradedAt).toBeNull();
    expect(stored.proExpiresAt).toBeNull();
    await Payment.deleteMany({ userId: user._id });
    await User.deleteOne({ _id: user._id });
  });

  it('denies indefinite access without timestamps or verified payment and does not repair the record', async () => {
    const email = `legacy-unknown-${randomUUID()}@example.invalid`;
    const user = await User.create({ name: 'Synthetic Legacy', email, passwordHash: 'synthetic-test-hash', isPro: true });
    expect(computeProSubscriptionState(user).isPro).toBe(false);
    expect((await resolveProSubscriptionState(user)).isPro).toBe(false);
    const dto = await toUserDto(user);
    expect(dto).toMatchObject({ isPro: false, isProExpired: true, daysRemaining: 0, proExpiresAt: null });
    const stored = await User.findOne({ _id: user._id }).lean();
    expect(stored).toMatchObject({ isPro: true, proUpgradedAt: null, proExpiresAt: null });
    await User.deleteOne({ _id: user._id });
  });

  it('does not extend an old verified payment beyond its derived expiry', async () => {
    const email = `legacy-expired-${randomUUID()}@example.invalid`;
    const user = await User.create({ name: 'Synthetic Legacy', email, passwordHash: 'synthetic-test-hash', isPro: true });
    await Payment.create({ userId: user._id, razorpayOrderId: `order_${randomUUID()}`, amount: 19900,
      currency: 'INR', receipt: `test-${randomUUID()}`, status: 'paid', verifiedAt: new Date(Date.now() - 45 * 86400000) });
    expect((await resolveProSubscriptionState(user)).isPro).toBe(false);
    expect((await getResolvedAiEntitlement(user)).plan).toBe('free');
    const stored = await User.findOne({ _id: user._id }).lean();
    expect(stored.isPro).toBe(true);
    expect(stored.proExpiresAt).toBeNull();
    await Payment.deleteMany({ userId: user._id });
    await User.deleteOne({ _id: user._id });
  });
});
