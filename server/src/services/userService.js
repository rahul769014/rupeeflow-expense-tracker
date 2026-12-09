import bcrypt from 'bcryptjs';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import User from '../models/User.js';
import { AppError } from '../utils/AppError.js';

const BCRYPT_SALT_ROUNDS = 12;

/**
 * Projects a Mongoose User document into a safe public DTO without passwordHash.
 * @param {import('mongoose').Document & { _id: any, name: string, email: string, createdAt: Date }} user
 */
export function toUserDto(user) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    isPro: Boolean(user.isPro),
    proUpgradedAt: user.proUpgradedAt || null,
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
