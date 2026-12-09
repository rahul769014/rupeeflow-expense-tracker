import {
  CSRF_COOKIE_NAME,
  clearAuthCookie,
  setAuthCookie,
  setCsrfCookie,
} from '../config/cookies.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { generateCsrfToken } from '../middleware/csrfMiddleware.js';
import User from '../models/User.js';
import { DEMO_USER_CREDENTIALS, resetDemoAccount } from '../seeds/seedCategories.js';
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
  const normalizedEmail = req.validated.body.email.trim().toLowerCase();
  const isDemoLogin = normalizedEmail === DEMO_USER_CREDENTIALS.email;

  if (isDemoLogin) {
    const demoExists = await User.exists({ email: DEMO_USER_CREDENTIALS.email });
    if (!demoExists) {
      await resetDemoAccount({ resetExistingTransactions: false });
    }
  }

  const { user, token } = await loginUser(req.validated.body);

  if (user.email === DEMO_USER_CREDENTIALS.email) {
    await resetDemoAccount({ resetExistingTransactions: true });
  }

  const csrfToken = generateCsrfToken();

  setAuthCookie(res, token);
  setCsrfCookie(res, csrfToken);

  return res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Logged in successfully',
    data: { user, csrfToken },
  });
});

export const logout = asyncHandler(async (req, res) => {
  if (req.user?.id) {
    const currentUser = await User.findOne({ _id: req.user.id }).select('email').lean();
    if (currentUser?.email === DEMO_USER_CREDENTIALS.email) {
      await resetDemoAccount({ resetExistingTransactions: true });
    }
  }

  clearAuthCookie(res);

  return res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Logged out successfully',
    data: null,
  });
});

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
