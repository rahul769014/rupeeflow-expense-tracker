import crypto from 'node:crypto';
import Razorpay from 'razorpay';
import { getEnv } from '../config/env.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import Payment from '../models/Payment.js';
import User from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import {
  PRO_DURATION_MS,
  computeProSubscriptionState,
  toUserDto,
} from './userService.js';

export const PRO_PLAN_AMOUNT_PAISE = 19900; // ₹199.00
export const PRO_PLAN_CURRENCY = 'INR';

let defaultOrderCreator = null;

/**
 * Allows tests to inject a deterministic Razorpay order creator without hitting Razorpay's live API.
 * @param {((options: { amount: number, currency: string, receipt: string }) => Promise<any>) | null} fn
 */
export function setOrderCreatorForTest(fn) {
  defaultOrderCreator = fn;
}

function getRazorpayCredentials() {
  const { razorpayKeyId, razorpayKeySecret } = getEnv();
  if (!razorpayKeyId || !razorpayKeySecret) {
    throw new AppError(
      'Razorpay payment gateway is not configured on the server',
      HTTP_STATUS.SERVICE_UNAVAILABLE
    );
  }
  return { razorpayKeyId, razorpayKeySecret };
}

async function createGatewayOrder(options, razorpayKeyId, razorpayKeySecret) {
  if (typeof defaultOrderCreator === 'function') {
    return defaultOrderCreator(options);
  }
  const client = new Razorpay({
    key_id: razorpayKeyId,
    key_secret: razorpayKeySecret,
  });
  return client.orders.create(options);
}

/**
 * Computes the expected Razorpay HMAC-SHA256 signature for an order + payment ID pair.
 * @param {string} orderId
 * @param {string} paymentId
 * @param {string} secret
 * @returns {string}
 */
export function computeRazorpaySignature(orderId, paymentId, secret) {
  return crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');
}

/**
 * Creates a ₹199 Razorpay order and records a pending Payment document for the authenticated user.
 * @param {string} userId
 */
export async function createProOrder(userId) {
  const { razorpayKeyId, razorpayKeySecret } = getRazorpayCredentials();

  const user = await User.findOne({ _id: userId }).select('_id isPro proUpgradedAt proExpiresAt');
  if (!user) {
    throw new AppError('Authentication required', HTTP_STATUS.UNAUTHORIZED);
  }

  const sub = computeProSubscriptionState(user);
  if (sub.shouldPersistExpiration) {
    await User.findOneAndUpdate({ _id: user._id }, { $set: { isPro: false } });
  }

  const receipt = `rf_pro_${String(userId).slice(-6)}_${Date.now().toString(36)}`;
  const order = await createGatewayOrder(
    {
      amount: PRO_PLAN_AMOUNT_PAISE,
      currency: PRO_PLAN_CURRENCY,
      receipt,
    },
    razorpayKeyId,
    razorpayKeySecret
  );

  await Payment.create({
    userId,
    razorpayOrderId: order.id,
    amount: Number(order.amount) || PRO_PLAN_AMOUNT_PAISE,
    currency: order.currency || PRO_PLAN_CURRENCY,
    receipt: order.receipt || receipt,
    status: 'created',
  });

  return {
    orderId: order.id,
    amount: Number(order.amount) || PRO_PLAN_AMOUNT_PAISE,
    currency: order.currency || PRO_PLAN_CURRENCY,
    keyId: razorpayKeyId,
  };
}

/**
 * Verifies Razorpay checkout signature using HMAC-SHA256, marks payment paid, and upgrades user to Pro.
 * @param {string} userId
 * @param {{ razorpay_order_id: string, razorpay_payment_id: string, razorpay_signature: string }} payload
 */
export async function verifyProPayment(
  userId,
  { razorpay_order_id, razorpay_payment_id, razorpay_signature }
) {
  const { razorpayKeySecret } = getRazorpayCredentials();

  const payment = await Payment.findOne({
    razorpayOrderId: razorpay_order_id,
    userId,
  });

  if (!payment) {
    throw new AppError('Payment order not found', HTTP_STATUS.NOT_FOUND);
  }

  const expectedSignature = computeRazorpaySignature(
    razorpay_order_id,
    razorpay_payment_id,
    razorpayKeySecret
  );

  const expectedBuf = Buffer.from(expectedSignature, 'utf8');
  const providedBuf = Buffer.from(razorpay_signature.trim().toLowerCase(), 'utf8');
  const isSignatureValid =
    expectedBuf.length === providedBuf.length && crypto.timingSafeEqual(expectedBuf, providedBuf);

  if (!isSignatureValid) {
    await Payment.findOneAndUpdate(
      { _id: payment._id, userId },
      { $set: { status: 'failed' } }
    );
    throw new AppError('Invalid payment signature', HTTP_STATUS.BAD_REQUEST);
  }

  await Payment.findOneAndUpdate(
    { _id: payment._id, userId },
    {
      $set: {
        razorpayPaymentId: razorpay_payment_id,
        razorpaySignature: razorpay_signature,
        status: 'paid',
      },
    }
  );

  const existingUser = await User.findOne({ _id: userId }).select(
    '_id isPro proUpgradedAt proExpiresAt'
  );
  if (!existingUser) {
    throw new AppError('User not found', HTTP_STATUS.NOT_FOUND);
  }

  const now = new Date();
  const sub = computeProSubscriptionState(existingUser, now);
  const baseDate =
    sub.isPro && sub.proExpiresAt && sub.proExpiresAt > now ? sub.proExpiresAt : now;
  const nextProExpiresAt = new Date(baseDate.getTime() + PRO_DURATION_MS);

  const updatedUser = await User.findOneAndUpdate(
    { _id: userId },
    {
      $set: {
        isPro: true,
        proUpgradedAt: now,
        proExpiresAt: nextProExpiresAt,
      },
    },
    { new: true, runValidators: true }
  );

  if (!updatedUser) {
    throw new AppError('User not found', HTTP_STATUS.NOT_FOUND);
  }

  return {
    user: toUserDto(updatedUser),
    orderId: razorpay_order_id,
    paymentId: razorpay_payment_id,
  };
}

/**
 * Lists all payment attempts for the authenticated user in reverse chronological order,
 * along with subscription billing summary fields.
 * @param {string} userId
 */
export async function listUserPayments(userId) {
  const [records, user] = await Promise.all([
    Payment.find({ userId }).sort({ createdAt: -1 }).lean(),
    User.findOne({ _id: userId }),
  ]);

  let userDto = null;
  if (user) {
    const sub = computeProSubscriptionState(user);
    if (sub.shouldPersistExpiration) {
      await User.findOneAndUpdate({ _id: user._id }, { $set: { isPro: false } });
      user.isPro = false;
    }
    userDto = toUserDto(user);
  }

  const payments = records.map((payment) => ({
    id: String(payment._id),
    razorpayOrderId: payment.razorpayOrderId,
    razorpayPaymentId: payment.razorpayPaymentId || null,
    amount: payment.amount,
    amountRupees: Number((payment.amount / 100).toFixed(2)),
    currency: payment.currency || 'INR',
    status: payment.status,
    description: 'RupeeFlow Pro Upgrade',
    createdAt: payment.createdAt,
  }));

  return {
    payments,
    nextBillingDate: userDto?.isPro ? userDto.proExpiresAt : null,
    daysRemaining: userDto?.daysRemaining ?? 0,
  };
}
