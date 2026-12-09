import crypto from 'node:crypto';
import { CSRF_COOKIE_NAME } from '../config/cookies.js';
import { getEnv } from '../config/env.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { AppError } from '../utils/AppError.js';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Generates a cryptographically random CSRF token for double-submit cookie verification.
 * @returns {string}
 */
export function generateCsrfToken() {
  return crypto.randomBytes(32).toString('hex');
}

function isAllowedOrigin(req, allowedOrigins) {
  const origin = req.get('origin');
  if (origin) {
    return allowedOrigins.includes(origin.replace(/\/+$/, ''));
  }

  const referer = req.get('referer');
  if (referer) {
    try {
      return allowedOrigins.includes(new URL(referer).origin);
    } catch {
      return false;
    }
  }

  return true;
}

/**
 * Enforces Origin/Referer allow-list and constant-time double-submit CSRF verification
 * on all state-changing requests.
 */
export function verifyCsrf(req, _res, next) {
  if (!MUTATING_METHODS.has(req.method)) {
    return next();
  }

  const { clientOrigins } = getEnv();
  if (!isAllowedOrigin(req, clientOrigins)) {
    return next(new AppError('Disallowed request origin', HTTP_STATUS.FORBIDDEN));
  }

  const cookieToken = req.cookies?.[CSRF_COOKIE_NAME];
  const headerToken = req.get('X-CSRF-Token') || req.get('X-XSRF-Token');

  if (
    typeof cookieToken !== 'string' ||
    typeof headerToken !== 'string' ||
    cookieToken.length === 0 ||
    headerToken.length === 0
  ) {
    return next(new AppError('Invalid or missing CSRF token', HTTP_STATUS.FORBIDDEN));
  }

  const cookieBuf = Buffer.from(cookieToken, 'utf8');
  const headerBuf = Buffer.from(headerToken, 'utf8');

  if (cookieBuf.length !== headerBuf.length || !crypto.timingSafeEqual(cookieBuf, headerBuf)) {
    return next(new AppError('Invalid or missing CSRF token', HTTP_STATUS.FORBIDDEN));
  }

  return next();
}
