import { HTTP_STATUS } from '../constants/httpStatus.js';
import User from '../models/User.js';
import { resolveProSubscriptionState } from '../services/userService.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const requireActivePro = asyncHandler(async (req, _res, next) => {
  const user = await User.findOne({ _id: req.user.id }).select('isPro proUpgradedAt proExpiresAt');
  if (!user || !(await resolveProSubscriptionState(user)).isPro) {
    throw new AppError('An active Pro membership is required to access this feature', HTTP_STATUS.FORBIDDEN);
  }
  next();
});
