import mongoose from 'mongoose';
import { TOKEN_COOKIE_NAME } from '../config/cookies.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import User from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { verifyAccessToken } from '../utils/jwt.js';

/**
 * Verifies the HttpOnly JWT cookie and attaches req.user = { id } on authenticated requests.
 */
export const requireAuth = asyncHandler(async (req, _res, next) => {
  const token = req.cookies?.[TOKEN_COOKIE_NAME];

  if (!token) {
    throw new AppError('Authentication required', HTTP_STATUS.UNAUTHORIZED);
  }

  const decoded = verifyAccessToken(token);
  const userId = decoded?.userId;

  if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
    throw new AppError('Authentication required', HTTP_STATUS.UNAUTHORIZED);
  }

  const existingUser = await User.findOne({ _id: userId }).select('_id email sessionVersion isDemoSession demoExpiresAt');
  if (!existingUser || !Number.isSafeInteger(decoded.sessionVersion) ||
      decoded.sessionVersion !== (existingUser.sessionVersion ?? 0) ||
      (existingUser.isDemoSession && (!existingUser.demoExpiresAt || existingUser.demoExpiresAt <= new Date()))) {
    throw new AppError('Authentication required', HTTP_STATUS.UNAUTHORIZED);
  }

  req.user = { id: String(existingUser._id), sessionVersion: decoded.sessionVersion,
    isDemoSession: Boolean(existingUser.isDemoSession || existingUser.email === 'demo@rupeeflow.app') };
  next();
});

export function requireFullAccount(req, _res, next) {
  if (req.user?.isDemoSession) return next(new AppError('Demo accounts cannot change account settings or purchase Pro', HTTP_STATUS.FORBIDDEN));
  return next();
}

export function requireSavingsGoalWriteAccess(req, _res, next) {
  if (req.user?.isDemoSession) return next(new AppError('Demo accounts cannot modify savings goals', HTTP_STATUS.FORBIDDEN));
  return next();
}
