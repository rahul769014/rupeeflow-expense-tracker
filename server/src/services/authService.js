import bcrypt from 'bcryptjs';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import User from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { signAccessToken } from '../utils/jwt.js';
import { isReservedDemoEmail } from './demoService.js';
import { resolveProSubscriptionState, toUserDto } from './userService.js';

const BCRYPT_SALT_ROUNDS = 12;
const DUMMY_BCRYPT_HASH = '$2a$12$C6UzMDM.H6dfI/f/IKcEeO6q8Q9z9q9z9q9z9q9z9q9z9q9z9q9zO';

/**
 * Registers a new user account and returns a safe user DTO + signed JWT.
 * @param {{ name: string, email: string, password: string }} payload
 */
export async function registerUser({ name, email, password }) {
  if (isReservedDemoEmail(email)) throw new AppError('An account with this email already exists', HTTP_STATUS.CONFLICT);
  const existing = await User.findOne({ email }).select('_id');
  if (existing) {
    throw new AppError('An account with this email already exists', HTTP_STATUS.CONFLICT);
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
  const user = await User.create({ name, email, passwordHash });
  const token = signAccessToken(user._id, user.sessionVersion ?? 0);

  return {
    user: await toUserDto(user),
    token,
  };
}

/**
 * Authenticates an existing user using constant-time bcrypt comparison.
 * Returns identical 401 message for unknown email or invalid password.
 * @param {{ email: string, password: string }} payload
 */
export async function loginUser({ email, password }) {
  const user = await User.findOne({ email }).select('+passwordHash');

  if (!user) {
    await bcrypt.compare(password, DUMMY_BCRYPT_HASH);
    throw new AppError('Invalid email or password', HTTP_STATUS.UNAUTHORIZED);
  }

  if (user.isDemoSession || isReservedDemoEmail(email)) throw new AppError('Invalid email or password', HTTP_STATUS.UNAUTHORIZED);
  const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
  if (!isPasswordValid) {
    throw new AppError('Invalid email or password', HTTP_STATUS.UNAUTHORIZED);
  }

  const sub = await resolveProSubscriptionState(user);
  if (sub.shouldPersistExpiration) {
    await User.findOneAndUpdate({ _id: user._id, isPro: true, proExpiresAt: user.proExpiresAt ?? null, proUpgradedAt: user.proUpgradedAt ?? null }, { $set: { isPro: false } });
    user.isPro = false;
  }

  const token = signAccessToken(user._id, user.sessionVersion ?? 0);

  return {
    user: await toUserDto(user),
    token,
  };
}

/**
 * Loads the authenticated user's safe profile DTO.
 * Automatically persists Pro expiration if proExpiresAt has passed.
 * @param {string} userId
 */
export async function getCurrentUser(userId) {
  const user = await User.findOne({ _id: userId });

  if (!user) {
    throw new AppError('Authentication required', HTTP_STATUS.UNAUTHORIZED);
  }

  const sub = await resolveProSubscriptionState(user);
  if (sub.shouldPersistExpiration) {
    await User.findOneAndUpdate({ _id: user._id, isPro: true, proExpiresAt: user.proExpiresAt ?? null, proUpgradedAt: user.proUpgradedAt ?? null }, { $set: { isPro: false } });
    user.isPro = false;
  }

  return toUserDto(user);
}
