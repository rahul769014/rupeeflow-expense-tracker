import bcrypt from 'bcryptjs';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import User from '../models/User.js';
import { AppError } from '../utils/AppError.js';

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
  const proUpgradedAt = user?.proUpgradedAt ? new Date(user.proUpgradedAt) : null;
  let proExpiresAt = user?.proExpiresAt ? new Date(user.proExpiresAt) : null;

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
      isPro: true,
      isProExpired: false,
      daysRemaining: PRO_DURATION_DAYS,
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
 * Projects a Mongoose User document into a safe public DTO without passwordHash.
 * @param {import('mongoose').Document & { _id: any, name: string, email: string, createdAt: Date }} user
 */
export function toUserDto(user) {
  const sub = computeProSubscriptionState(user);

  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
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
    { new: true, runValidators: true }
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
export async function changeUserPassword(userId, { currentPassword, newPassword }) {
  const user = await User.findOne({ _id: userId }).select('+passwordHash');

  if (!user) {
    throw new AppError('Authentication required', HTTP_STATUS.UNAUTHORIZED);
  }

  const isCurrentValid = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!isCurrentValid) {
    throw new AppError('Current password is incorrect', HTTP_STATUS.UNAUTHORIZED);
  }

  const passwordHash = await bcrypt.hash(newPassword, BCRYPT_SALT_ROUNDS);
  await User.findOneAndUpdate(
    { _id: userId },
    { $set: { passwordHash } },
    { runValidators: true }
  );
}
