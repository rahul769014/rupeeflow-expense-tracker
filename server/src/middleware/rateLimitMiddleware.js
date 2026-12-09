import rateLimit from 'express-rate-limit';
import { HTTP_STATUS } from '../constants/httpStatus.js';

/**
 * Creates a rate limiter for authentication endpoints (register/login).
 * @param {{ windowMs?: number, max?: number }} [options]
 */
export function createAuthRateLimiter(options = {}) {
  const defaultMax = process.env.NODE_ENV === 'test' ? 100 : 20;

  return rateLimit({
    windowMs: options.windowMs ?? 15 * 60 * 1000,
    max: options.max ?? (Number(process.env.AUTH_RATE_LIMIT_MAX) || defaultMax),
    standardHeaders: true,
    legacyHeaders: false,
    handler(_req, res) {
      res.status(HTTP_STATUS.TOO_MANY_REQUESTS).json({
        success: false,
        message: 'Too many authentication attempts. Please try again later.',
      });
    },
  });
}

export const authRateLimiter = createAuthRateLimiter();
