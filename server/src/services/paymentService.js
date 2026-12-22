import crypto from 'node:crypto';
import mongoose from 'mongoose';
import Razorpay from 'razorpay';
import { getEnv } from '../config/env.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import Payment from '../models/Payment.js';
import User from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { PRO_DURATION_MS, resolveProSubscriptionState, toUserDto } from './userService.js';

export const PRO_PLAN_AMOUNT_PAISE = 19900;
export const PRO_PLAN_CURRENCY = 'INR';
let orderCreator = null;
let paymentFetcher = null;
let orderPaymentsFetcher = null;

// Test seams never select a gateway from request data.
export function setOrderCreatorForTest(fn) { orderCreator = fn; }
export function setPaymentFetcherForTest(fn) { paymentFetcher = fn; }
export function setOrderPaymentsFetcherForTest(fn) { orderPaymentsFetcher = fn; }

function getTestGateway() {
  const { razorpayKeyId, razorpayKeySecret } = getEnv();
  if (!razorpayKeyId?.startsWith('rzp_test_') || !razorpayKeySecret) {
    throw new AppError('Razorpay Test Mode is not configured', HTTP_STATUS.SERVICE_UNAVAILABLE);
  }
  return { keyId: razorpayKeyId, keySecret: razorpayKeySecret };
}

function gatewayClient({ keyId, keySecret }) {
  return new Razorpay({ key_id: keyId, key_secret: keySecret });
}

export function computeRazorpaySignature(orderId, paymentId, secret) {
  return crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');
}

export async function createProOrder(userId) {
  const gateway = getTestGateway();
  const user = await User.findOne({ _id: userId }).select('_id');
  if (!user) throw new AppError('Authentication required', HTTP_STATUS.UNAUTHORIZED);
  await requireTransactionSupport();
  const receipt = `rf_pro_${String(userId).slice(-6)}_${crypto.randomBytes(6).toString('hex')}`;
  const options = { amount: PRO_PLAN_AMOUNT_PAISE, currency: PRO_PLAN_CURRENCY, receipt };
  const order = orderCreator
    ? await orderCreator(options)
    : await gatewayClient(gateway).orders.create(options);
  if (!order?.id || Number(order.amount) !== options.amount || order.currency !== options.currency) {
    throw new AppError('Invalid gateway order', HTTP_STATUS.SERVICE_UNAVAILABLE);
  }
  await Payment.create({
    userId, razorpayOrderId: order.id, amount: options.amount,
    currency: options.currency, receipt: order.receipt || receipt, status: 'created',
  });
  return { orderId: order.id, amount: options.amount, currency: options.currency, keyId: gateway.keyId };
}

function verifySignature(orderId, paymentId, signature, secret) {
  if (typeof signature !== 'string' || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  const expected = Buffer.from(computeRazorpaySignature(orderId, paymentId, secret), 'hex');
  return crypto.timingSafeEqual(expected, Buffer.from(signature, 'hex'));
}

function checkStoredOrder(payment) {
  if (payment.amount !== PRO_PLAN_AMOUNT_PAISE || payment.currency !== PRO_PLAN_CURRENCY) {
    throw new AppError('Payment order details do not match', HTTP_STATUS.BAD_REQUEST);
  }
}

async function requireTransactionSupport() {
  const hello = await mongoose.connection.db.admin().command({ hello: 1 });
  if (!hello.logicalSessionTimeoutMinutes || (!hello.setName && hello.msg !== 'isdbgrid')) {
    throw new AppError('Payment fulfillment requires MongoDB transactions', HTTP_STATUS.SERVICE_UNAVAILABLE);
  }
  await Payment.init();
  const indexes = await Payment.collection.indexes();
  const uniquePayment = indexes.some(i => i.key?.razorpayPaymentId === 1 && i.unique && i.partialFilterExpression?.razorpayPaymentId?.$type === 'string');
  if (!uniquePayment) throw new AppError('Payment fulfillment index is unavailable', HTTP_STATUS.SERVICE_UNAVAILABLE);
}

function paymentMethodFromGateway(value) {
  return ['card', 'netbanking', 'upi', 'wallet', 'emi'].includes(value) ? value : null;
}

function assertGatewayPayment(payment, orderId, storedPayment, statusCode = HTTP_STATUS.BAD_REQUEST) {
  if (!payment || typeof payment.id !== 'string' || payment.order_id !== orderId ||
      Number(payment.amount) !== storedPayment.amount || payment.currency !== storedPayment.currency) {
    throw new AppError('Gateway payment details do not match the order', statusCode);
  }
}

async function fulfillCapturedPayment(userId, orderId, paymentId, signature, gatewayPayment) {
  await requireTransactionSupport();
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      const current = await Payment.findOne({ razorpayOrderId: orderId, userId }).session(session);
      if (!current) throw new AppError('Payment order not found', HTTP_STATUS.NOT_FOUND);
      checkStoredOrder(current);
      const user = await User.findOne({ _id: userId }).session(session);
      if (!user) throw new AppError('User not found', HTTP_STATUS.NOT_FOUND);
      if (current.status === 'paid') {
        if (current.razorpayPaymentId !== paymentId) {
          throw new AppError('Payment order already fulfilled', HTTP_STATUS.CONFLICT);
        }
        result = { status: 'paid', user: await toUserDto(user), orderId, paymentId };
        return;
      }

      const now = new Date();
      const sub = await resolveProSubscriptionState(user, now);
      const base = sub.isPro && sub.proExpiresAt && sub.proExpiresAt > now ? sub.proExpiresAt : now;
      const updated = await User.findOneAndUpdate(
        { _id: userId },
        { $set: { isPro: true, proUpgradedAt: now, proExpiresAt: new Date(base.getTime() + PRO_DURATION_MS) } },
        { returnDocument: 'after', runValidators: true, session }
      );
      if (!updated) throw new AppError('User not found', HTTP_STATUS.NOT_FOUND);

      current.razorpayPaymentId = paymentId;
      if (signature) current.razorpaySignature = signature;
      current.status = 'paid';
      current.verifiedAt = now;
      current.lastReconciledAt = now;
      current.paymentMethod = paymentMethodFromGateway(gatewayPayment?.method);
      current.lastAttemptPaymentId = paymentId;
      await current.save({ session });
      result = { status: 'paid', user: await toUserDto(updated), orderId, paymentId };
    }, { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } });
    return result;
  } catch (err) {
    if (err?.code === 11000) throw new AppError('Payment already fulfilled', HTTP_STATUS.CONFLICT);
    if (err?.code === 20 || err?.codeName === 'IllegalOperation') {
      throw new AppError('Payment fulfillment requires MongoDB transactions', HTTP_STATUS.SERVICE_UNAVAILABLE);
    }
    throw err;
  } finally {
    await session.endSession();
  }
}

async function saveObservedAttempt({ payment, userId, status, gatewayPayment = null, checkoutClosed = false, version = null }) {
  const filter = { _id: payment._id, userId, status: { $ne: 'paid' } };
  if (version !== null) filter.reconciliationVersion = version;
  const now = new Date();
  const update = {
    $set: {
      status,
      lastReconciledAt: now,
      ...(checkoutClosed ? { checkoutClosedAt: now } : {}),
      ...(gatewayPayment?.id ? { lastAttemptPaymentId: gatewayPayment.id } : {}),
      ...(gatewayPayment ? { paymentMethod: paymentMethodFromGateway(gatewayPayment.method) } : {}),
    },
  };
  const updated = await Payment.findOneAndUpdate(filter, update, { returnDocument: 'after' });
  const current = updated || await Payment.findOne({ _id: payment._id, userId });
  if (!current) throw new AppError('Payment order not found', HTTP_STATUS.NOT_FOUND);
  return current.status === 'created' ? 'pending' : current.status;
}

// Gateway I/O occurs before the transaction so driver retries cannot repeat external calls.
export async function verifyProPayment(userId, payload) {
  const gateway = getTestGateway();
  const { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature } = payload;
  const payment = await Payment.findOne({ razorpayOrderId: orderId, userId });
  if (!payment) throw new AppError('Payment order not found', HTTP_STATUS.NOT_FOUND);
  if (!verifySignature(orderId, paymentId, signature, gateway.keySecret)) {
    throw new AppError('Invalid payment signature', HTTP_STATUS.BAD_REQUEST);
  }
  checkStoredOrder(payment);
  let observed;
  try {
    observed = paymentFetcher
      ? await paymentFetcher(paymentId, orderId)
      : await gatewayClient(gateway).payments.fetch(paymentId);
  } catch {
    throw new AppError('Unable to verify gateway payment', HTTP_STATUS.SERVICE_UNAVAILABLE);
  }
  assertGatewayPayment(observed, orderId, payment);
  if (observed.id !== paymentId) throw new AppError('Gateway payment ID does not match', HTTP_STATUS.BAD_REQUEST);

  if (observed.status === 'captured' && observed.captured !== false) {
    return fulfillCapturedPayment(userId, orderId, paymentId, signature, observed);
  }
  if (observed.status === 'failed') {
    const status = await saveObservedAttempt({ payment, userId, status: 'failed', gatewayPayment: observed });
    return { status, user: null, orderId, paymentId };
  }
  if (observed.status === 'authorized' || observed.status === 'created') {
    const status = await saveObservedAttempt({ payment, userId, status: 'pending', gatewayPayment: observed });
    return { status, user: null, orderId, paymentId };
  }
  throw new AppError('Gateway payment status is not recognized', HTTP_STATUS.BAD_REQUEST);
}

async function fetchGatewayOrderAndPayments(gateway, orderId) {
  try {
    if (orderPaymentsFetcher) return await orderPaymentsFetcher(orderId);
    const client = gatewayClient(gateway);
    const [order, collection] = await Promise.all([
      client.orders.fetch(orderId),
      client.orders.fetchPayments(orderId),
    ]);
    if (!Array.isArray(collection?.items)) throw new Error('Invalid payment collection');
    return { order, payments: collection.items };
  } catch {
    throw new AppError('Unable to reconcile gateway payment', HTTP_STATUS.SERVICE_UNAVAILABLE);
  }
}

function getReconciledStatus(order, attempts, checkoutClosed, currentStatus) {
  // Order-level paid state without a matching captured payment is inconsistent;
  // keep it unresolved until the payment list confirms the captured record.
  if (order.status === 'paid') return 'pending';
  if (attempts.some((item) => item.status === 'authorized' || item.status === 'created')) return 'pending';
  if (attempts.length > 0 && attempts.every((item) => item.status === 'failed')) return 'failed';
  if (checkoutClosed && attempts.length === 0 && order.status === 'created') return 'cancelled';
  if (currentStatus === 'cancelled' && attempts.length === 0 && order.status === 'created') return 'cancelled';
  return 'pending';
}

export async function reconcileProPayment(userId, orderId, checkoutClosed = false) {
  const gateway = getTestGateway();
  const payment = await Payment.findOne({ razorpayOrderId: orderId, userId });
  if (!payment) throw new AppError('Payment order not found', HTTP_STATUS.NOT_FOUND);
  checkStoredOrder(payment);
  if (payment.status === 'paid') {
    const user = await User.findOne({ _id: userId });
    if (!user) throw new AppError('User not found', HTTP_STATUS.NOT_FOUND);
    return {
      status: 'paid',
      orderId,
      paymentId: payment.razorpayPaymentId,
      receiptAvailable: Boolean(payment.verifiedAt || payment.updatedAt),
      user: await toUserDto(user),
    };
  }

  // A monotonically increasing version prevents a slower, older gateway response
  // from overwriting the result of a newer concurrent reconciliation.
  const reserved = await Payment.findOneAndUpdate(
    { _id: payment._id, userId, status: { $ne: 'paid' } },
    { $inc: { reconciliationVersion: 1 } },
    { returnDocument: 'after' }
  );
  if (!reserved) return reconcileProPayment(userId, orderId, checkoutClosed);
  const version = reserved.reconciliationVersion;
  const { order, payments: attempts } = await fetchGatewayOrderAndPayments(gateway, orderId);
  if (!order || order.id !== orderId || Number(order.amount) !== payment.amount || order.currency !== payment.currency ||
      !Array.isArray(attempts)) {
    throw new AppError('Gateway order details do not match', HTTP_STATUS.SERVICE_UNAVAILABLE);
  }

  const ownedAttempts = attempts.filter((attempt) => attempt?.order_id === orderId);
  for (const attempt of ownedAttempts) {
    assertGatewayPayment(attempt, orderId, payment, HTTP_STATUS.SERVICE_UNAVAILABLE);
  }
  const captures = ownedAttempts.filter((attempt) => attempt.status === 'captured' && attempt.captured !== false);
  if (captures.length > 1) throw new AppError('Multiple captured payments require manual review', HTTP_STATUS.CONFLICT);
  if (captures.length === 1) {
    const captured = captures[0];
    const result = await fulfillCapturedPayment(userId, orderId, captured.id, null, captured);
    return { status: result.status, orderId, paymentId: result.paymentId, receiptAvailable: true, user: result.user };
  }

  const status = getReconciledStatus(order, ownedAttempts, checkoutClosed, payment.status);
  const lastAttempt = ownedAttempts.at(-1) || null;
  const savedStatus = await saveObservedAttempt({
    payment: reserved,
    userId,
    status,
    gatewayPayment: lastAttempt,
    checkoutClosed,
    version,
  });
  return { status: savedStatus, orderId, paymentId: lastAttempt?.id || null, receiptAvailable: false };
}

export async function listUserPayments(userId) {
  const [records, user] = await Promise.all([
    Payment.find({ userId }).sort({ createdAt: -1 }).lean(),
    User.findOne({ _id: userId }),
  ]);
  const userDto = user ? await toUserDto(user) : null;
  const payments = records.map((payment) => ({
    id: String(payment._id),
    razorpayOrderId: payment.razorpayOrderId,
    razorpayPaymentId: payment.razorpayPaymentId || null,
    lastAttemptPaymentId: payment.lastAttemptPaymentId || null,
    amount: payment.amount,
    amountRupees: Number((payment.amount / 100).toFixed(2)),
    currency: payment.currency || PRO_PLAN_CURRENCY,
    status: payment.status === 'created' ? 'pending' : payment.status,
    description: 'RupeeFlow Pro Upgrade',
    createdAt: payment.createdAt,
    verifiedAt: payment.verifiedAt || (payment.status === 'paid' ? payment.updatedAt : null),
    lastReconciledAt: payment.lastReconciledAt || null,
    paymentMethod: payment.paymentMethod || null,
    receiptAvailable: payment.status === 'paid' && Boolean(payment.verifiedAt || payment.updatedAt),
    isDemo: true,
  }));
  return { payments, membershipExpiresAt: userDto?.proExpiresAt || null, daysRemaining: userDto?.daysRemaining ?? 0 };
}
