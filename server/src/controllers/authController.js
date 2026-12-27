import mongoose from 'mongoose';
import {
  CSRF_COOKIE_NAME, TOKEN_COOKIE_NAME, clearAuthCookie, setAuthCookie, setCsrfCookie,
} from '../config/cookies.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { generateCsrfToken } from '../middleware/csrfMiddleware.js';
import User from '../models/User.js';
import { DEMO_USER_CREDENTIALS } from '../seeds/seedCategories.js';
import { createDemoSession } from '../services/demoService.js';
import { getCurrentUser, loginUser, registerUser } from '../services/authService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sessionVersionMatch, verifyAccessToken } from '../utils/jwt.js';

export const getCsrfToken = (_req, res) => {
  const csrfToken = generateCsrfToken();
  setCsrfCookie(res, csrfToken);
  return res.status(HTTP_STATUS.OK).json({ success: true, data: { csrfToken } });
};

function finishAuthentication(res, result, status, message) {
  const csrfToken = generateCsrfToken();
  setAuthCookie(res, result.token);
  setCsrfCookie(res, csrfToken);
  return res.status(status).json({ success: true, message, data: { user: result.user, csrfToken } });
}

export const register = asyncHandler(async (req, res) => {
  const result = await registerUser(req.validated.body);
  return res.status(HTTP_STATUS.CREATED).json({
    success: true, message: 'Account created successfully. Please log in.', data: { user: result.user },
  });
});

export const login = asyncHandler(async (req, res) => {
  const credentials = req.validated.body;
  const result = credentials.email === DEMO_USER_CREDENTIALS.email
    ? await createDemoSession(credentials.password)
    : await loginUser(credentials);
  return finishAuthentication(res, result, HTTP_STATUS.OK, 'Logged in successfully');
});

// CSRF is checked by the route. An already invalid token can be safely cleared.
export const logout = asyncHandler(async (req, res) => {
  const token = req.cookies?.[TOKEN_COOKIE_NAME];
  let decoded;
  if (token) {
    try { decoded = verifyAccessToken(token); }
    catch (error) {
      if (!['JsonWebTokenError', 'TokenExpiredError', 'NotBeforeError'].includes(error.name)) throw error;
    }
  }
  if (decoded && mongoose.Types.ObjectId.isValid(decoded.userId) && Number.isSafeInteger(decoded.sessionVersion)) {
    await User.updateOne(
      { _id: decoded.userId, ...sessionVersionMatch(decoded.sessionVersion) },
      { $inc: { sessionVersion: 1 } }
    );
  }
  clearAuthCookie(res);
  return res.status(HTTP_STATUS.OK).json({ success: true, message: 'Logged out successfully', data: null });
});

export const getMe = asyncHandler(async (req, res) => {
  const user = await getCurrentUser(req.user.id);
  const existing = req.cookies?.[CSRF_COOKIE_NAME];
  const csrfToken = typeof existing === 'string' && existing.length ? existing : generateCsrfToken();
  setCsrfCookie(res, csrfToken);
  return res.status(HTTP_STATUS.OK).json({ success: true, data: { user, csrfToken } });
});
