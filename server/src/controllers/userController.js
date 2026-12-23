import { setAuthCookie } from '../config/cookies.js';
import { signAccessToken } from '../utils/jwt.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { changeUserPassword, updateUserProfile } from '../services/userService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const updateProfile = asyncHandler(async (req, res) => {
  const user = await updateUserProfile(req.user.id, req.validated.body);

  return res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Profile updated successfully',
    data: { user },
  });
});

export const changePassword = asyncHandler(async (req, res) => {
  const version = await changeUserPassword(req.user.id, req.validated.body, req.user.sessionVersion);
  setAuthCookie(res, signAccessToken(req.user.id, version));

  return res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Password updated successfully',
    data: null,
  });
});
