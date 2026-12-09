import { ZodError } from 'zod';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { AppError } from '../utils/AppError.js';

const DB_ERROR_NAMES = new Set([
  'MongoNetworkError',
  'MongoServerSelectionError',
  'MongooseServerSelectionError',
  'MongoTimeoutError',
]);

/**
 * Handles unmatched API routes with a clean 404 JSON error.
 */
export function notFoundHandler(_req, _res, next) {
  next(new AppError('Route not found', HTTP_STATUS.NOT_FOUND));
}

/**
 * Centralized Express error handler mapping operational, validation, auth, and DB errors.
 */
export function errorMiddleware(err, _req, res, _next) {
  if (err instanceof AppError) {
    const payload = { success: false, message: err.message };
    if (err.errors && err.errors.length > 0) {
      payload.errors = err.errors;
    }
    return res.status(err.statusCode).json(payload);
  }

  if (err instanceof ZodError) {
    return res.status(HTTP_STATUS.BAD_REQUEST).json({
      success: false,
      message: 'Validation failed',
      errors: err.issues.map((issue) => ({
        field: issue.path.join('.') || 'body',
        message: issue.message,
      })),
    });
  }

  if (err?.name === 'ValidationError' && err.errors) {
    const errors = Object.values(err.errors).map((item) => ({
      field: item.path || 'field',
      message: item.message,
    }));
    return res.status(HTTP_STATUS.BAD_REQUEST).json({
      success: false,
      message: 'Validation failed',
      errors,
    });
  }

  if (err?.name === 'CastError') {
    return res.status(HTTP_STATUS.BAD_REQUEST).json({
      success: false,
      message: 'Invalid resource identifier',
    });
  }

  if (err?.code === 11000) {
    const isEmailConflict = Boolean(err.keyPattern?.email || err.keyValue?.email);
    return res.status(HTTP_STATUS.CONFLICT).json({
      success: false,
      message: isEmailConflict
        ? 'An account with this email already exists'
        : 'Duplicate resource conflict',
    });
  }

  if (err?.name === 'JsonWebTokenError' || err?.name === 'TokenExpiredError') {
    return res.status(HTTP_STATUS.UNAUTHORIZED).json({
      success: false,
      message: 'Authentication required',
    });
  }

  if (err?.type === 'entity.parse.failed') {
    return res.status(HTTP_STATUS.BAD_REQUEST).json({
      success: false,
      message: 'Invalid JSON request body',
    });
  }

  if (DB_ERROR_NAMES.has(err?.name)) {
    console.error('Database error:', err.message);
    return res.status(HTTP_STATUS.SERVICE_UNAVAILABLE).json({
      success: false,
      message: 'Service temporarily unavailable',
    });
  }

  console.error('Unhandled error:', err?.message || err);
  return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json({
    success: false,
    message: 'Something went wrong. Please try again.',
  });
}
