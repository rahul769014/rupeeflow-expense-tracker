import {
  CSRF_COOKIE_NAME,
  clearAuthCookie,
  setAuthCookie,
  setCsrfCookie,
} from '../config/cookies.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { generateCsrfToken } from '../middleware/csrfMiddleware.js';
import { getCurrentUser, loginUser, registerUser } from '../services/authService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getCsrfToken = (_req, res) => {
  const csrfToken = generateCsrfToken();
  setCsrfCookie(res, csrfToken);

  return res.status(HTTP_STATUS.OK).json({
    success: true,
    data: { csrfToken },
  });
};

export const register = asyncHandler(async (req, res) => {
  const { user, token } = await registerUser(req.validated.body);
  const csrfToken = generateCsrfToken();

  setAuthCookie(res, token);
  setCsrfCookie(res, csrfToken);

  return res.status(HTTP_STATUS.CREATED).json({
    success: true,
    message: 'Account created successfully',
    data: { user, csrfToken },
  });
});

export const login = asyncHandler(async (req, res) => {
  const { user, token } = await loginUser(req.validated.body);
  const csrfToken = generateCsrfToken();

  setAuthCookie(res, token);
  setCsrfCookie(res, csrfToken);

  return res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Logged in successfully',
    data: { user, csrfToken },
  });
});

export const logout = (_req, res) => {
  clearAuthCookie(res);

  return res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Logged out successfully',
    data: null,
  });
};

export const getMe = asyncHandler(async (req, res) => {
  const user = await getCurrentUser(req.user.id);
  const existingCsrf = req.cookies?.[CSRF_COOKIE_NAME];
  const csrfToken =
    typeof existingCsrf === 'string' && existingCsrf.length > 0
      ? existingCsrf
      : generateCsrfToken();

  setCsrfCookie(res, csrfToken);

  return res.status(HTTP_STATUS.OK).json({
    success: true,
    data: { user, csrfToken },
  });
});
