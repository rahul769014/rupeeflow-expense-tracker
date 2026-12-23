import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import Category from '../models/Category.js';
import Transaction from '../models/Transaction.js';
import MoneyGuideConversation from '../models/MoneyGuideConversation.js';
import User from '../models/User.js';
import { buildDemoTransactions, DEMO_USER_CREDENTIALS, seedDefaultCategories } from '../seeds/seedCategories.js';
import { AppError } from '../utils/AppError.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { signAccessToken } from '../utils/jwt.js';
import { toUserDto } from './userService.js';

const DEMO_LIFETIME_MS = 60 * 60 * 1000;
const digest = value => crypto.createHash('sha256').update(String(value)).digest();

export function isReservedDemoEmail(email) {
  const normalized = String(email).trim().toLowerCase();
  return normalized === DEMO_USER_CREDENTIALS.email || normalized.endsWith('@demo.invalid');
}

// Only expired, explicitly marked demo sessions are eligible for cleanup.
async function cleanExpiredDemoSessions() {
  const expired = await User.find({ isDemoSession: true, demoExpiresAt: { $lte: new Date() } }).select('_id').limit(100).lean();
  if (!expired.length) return;
  const ids = expired.map(user => user._id);
  await Transaction.deleteMany({ userId: { $in: ids } });
  await MoneyGuideConversation.deleteMany({ userId: { $in: ids } });
  await User.deleteMany({ _id: { $in: ids }, isDemoSession: true, demoExpiresAt: { $lte: new Date() } });
}

export async function createDemoSession(password) {
  if (!crypto.timingSafeEqual(digest(password), digest(DEMO_USER_CREDENTIALS.password))) {
    throw new AppError('Invalid email or password', HTTP_STATUS.UNAUTHORIZED);
  }
  await cleanExpiredDemoSessions();
  await seedDefaultCategories();
  const categories = await Category.find({ isDefault: true, userId: null }).lean();
  const map = new Map(categories.map(cat => [`${cat.type}:${cat.slug}`, cat]));
  const user = await User.create({
    name: 'Demo user', email: `session-${crypto.randomUUID()}@demo.invalid`,
    passwordHash: await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 12),
    isDemoSession: true, demoExpiresAt: new Date(Date.now() + DEMO_LIFETIME_MS),
  });
  try {
    await Transaction.insertMany(buildDemoTransactions(map, user._id));
  } catch (error) {
    await Transaction.deleteMany({ userId: user._id });
    await User.deleteOne({ _id: user._id, isDemoSession: true });
    throw error;
  }
  return { user: await toUserDto(user), token: signAccessToken(user._id, user.sessionVersion ?? 0) };
}
