import bcrypt from 'bcryptjs';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import Payment from '../models/Payment.js';
import User from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { sessionVersionMatch } from '../utils/jwt.js';

const BCRYPT_SALT_ROUNDS = 12;
export const PRO_DURATION_DAYS = 30;
export const PRO_DURATION_MS = PRO_DURATION_DAYS * 24 * 60 * 60 * 1000;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Computes effective Pro subscription state, expiry date, and days remaining.
 * Includes backwards-compatible 30-day fallback for legacy Pro users with null proExpiresAt.
 * @param {any} user
 * @param {Date} [now]
 */
export function computeProSubscriptionState(user, now = new Date()) {
  const rawIsPro = Boolean(user?.isPro);
  const validDate = (value) => {
    if (!value) return null;
    const date = new Date(value);
    return Number.isFinite(date.getTime()) ? date : null;
  };
  const proUpgradedAt = validDate(user?.proUpgradedAt);
  let proExpiresAt = validDate(user?.proExpiresAt);

  if (rawIsPro && !proExpiresAt && proUpgradedAt) {
    proExpiresAt = new Date(proUpgradedAt.getTime() + PRO_DURATION_MS);
  }

  const nowMs = now.getTime();
  const expiresMs = proExpiresAt ? proExpiresAt.getTime() : null;

  if (rawIsPro && expiresMs !== null && expiresMs <= nowMs) {
    return {
      isPro: false,
      isProExpired: true,
      daysRemaining: 0,
      proUpgradedAt,
      proExpiresAt,
      shouldPersistExpiration: true,
    };
  }

  if (rawIsPro && expiresMs !== null) {
    const daysRemaining = Math.max(0, Math.ceil((expiresMs - nowMs) / MS_PER_DAY));
    return {
      isPro: true,
      isProExpired: false,
      daysRemaining,
      proUpgradedAt,
      proExpiresAt,
      shouldPersistExpiration: false,
    };
  }

  if (rawIsPro) {
    return {
      isPro: false,
      isProExpired: true,
      daysRemaining: 0,
      proUpgradedAt,
      proExpiresAt: null,
      shouldPersistExpiration: false,
    };
  }

  return {
    isPro: false,
    isProExpired: Boolean(proExpiresAt !== null),
    daysRemaining: 0,
    proUpgradedAt,
    proExpiresAt,
    shouldPersistExpiration: false,
  };
}

/**
 * Preserves a timestamp-less legacy membership only when a paid, verified payment
 * provides an auditable start date. This read-only fallback grants at most 30 days
 * from the latest verified payment and never repairs or changes the stored user.
 */
export async function resolveProSubscriptionState(user, now = new Date()) {
  const state = computeProSubscriptionState(user, now);
  if (!user?.isPro || state.proExpiresAt || state.proUpgradedAt) return state;

  const latestPaid = await Payment.findOne({
    userId: user._id,
    status: 'paid',
    verifiedAt: { $type: 'date' },
  }).sort({ verifiedAt: -1 }).select('verifiedAt').lean();
  if (!latestPaid?.verifiedAt) return state;

  const paidAt = new Date(latestPaid.verifiedAt);
  if (!Number.isFinite(paidAt.getTime())) return state;
  const derivedExpiry = new Date(paidAt.getTime() + PRO_DURATION_MS);
  return { ...computeProSubscriptionState({ isPro: true, proUpgradedAt: paidAt, proExpiresAt: derivedExpiry }, now),
    // Legacy fallback is deliberately read-only. Do not persist expiration or a guessed repair.
    shouldPersistExpiration: false };
}

/**
 * Projects a Mongoose User document into a safe public DTO without passwordHash.
 * @param {import('mongoose').Document & { _id: any, name: string, email: string, createdAt: Date }} user
 */
export async function toUserDto(user) {
  const sub = await resolveProSubscriptionState(user);

  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    isDemoSession: Boolean(user.isDemoSession),
    hasProfilePhoto: Boolean(user.profilePhoto?.publicId),
    profilePhotoRevision: user.profilePhoto?.revision ?? null,
    isPro: sub.isPro,
    isProExpired: sub.isProExpired,
    daysRemaining: sub.daysRemaining,
    proUpgradedAt: sub.proUpgradedAt,
    proExpiresAt: sub.proExpiresAt,
    createdAt: user.createdAt,
  };
}

/**
 * Updates the authenticated user's display name.
 * @param {string} userId
 * @param {{ name: string }} payload
 */
export async function updateUserProfile(userId, { name }) {
  const updatedUser = await User.findOneAndUpdate(
    { _id: userId },
    { $set: { name } },
    { returnDocument: 'after', runValidators: true }
  );

  if (!updatedUser) {
    throw new AppError('User not found', HTTP_STATUS.NOT_FOUND);
  }

  return toUserDto(updatedUser);
}

/**
 * Changes the authenticated user's password after verifying currentPassword.
 * @param {string} userId
 * @param {{ currentPassword: string, newPassword: string }} payload
 */
export async function changeUserPassword(userId, { currentPassword, newPassword }, sessionVersion = 0) {
  const user = await User.findOne({ _id: userId, ...sessionVersionMatch(sessionVersion) }).select('+passwordHash');

  if (!user) {
    throw new AppError('Authentication required', HTTP_STATUS.UNAUTHORIZED);
  }

  const isCurrentValid = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!isCurrentValid) {
    throw new AppError('Current password is incorrect', HTTP_STATUS.BAD_REQUEST);
  }

  const passwordHash = await bcrypt.hash(newPassword, BCRYPT_SALT_ROUNDS);
  const updated = await User.findOneAndUpdate(
    { _id: userId, passwordHash: user.passwordHash, ...sessionVersionMatch(sessionVersion) },
    { $set: { passwordHash }, $inc: { sessionVersion: 1 } },
    { returnDocument: 'after', runValidators: true }
  );
  if (!updated) throw new AppError('Account changed. Please sign in again.', HTTP_STATUS.CONFLICT);
  return updated.sessionVersion;
}
