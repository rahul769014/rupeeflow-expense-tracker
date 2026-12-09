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

  const existingUser = await User.findOne({ _id: userId }).select('_id');
  if (!existingUser) {
    throw new AppError('Authentication required', HTTP_STATUS.UNAUTHORIZED);
  }

  req.user = { id: String(existingUser._id) };
  next();
});
