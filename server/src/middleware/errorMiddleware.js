import { ZodError } from 'zod';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { AppError } from '../utils/AppError.js';
import devLog from '../../../scripts/local-dev-log.cjs';

const DB_ERROR_NAMES = new Set([
  'MongoNetworkError',
  'MongoServerSelectionError',
  'MongooseServerSelectionError',
  'MongoTimeoutError',
]);

function safeErrorOrigin(error) {
  const frames = typeof error?.stack === 'string' ? error.stack.split('\n').slice(1) : [];
  const origins = [];
  for (const frame of frames) {
    const match = frame.match(/[\\/]src[\\/](?:[^\\/()]+[\\/])*([^\\/()]+\.js):(\d+):\d+/);
    if (match) origins.push(`${match[1]}:${match[2]}`);
    if (origins.length === 5) break;
  }
  return origins.length ? origins.join(' <- ') : 'unavailable';
}

/**
 * Handles unmatched API routes with a clean 404 JSON error.
 */
export function notFoundHandler(_req, _res, next) {
  next(new AppError('Route not found', HTTP_STATUS.NOT_FOUND));
}

/**
 * Centralized Express error handler mapping operational, validation, auth, and DB errors.
 */
export function errorMiddleware(err, req, res, _next) {
  res.once('finish', () => devLog.writeEvent('backend_error', {
    requestId: req.requestId, method: req.method, route: req.diagnosticRoute || '/api/[unmatched]',
    status: res.statusCode, errorType: devLog.safeErrorType(err),
  }));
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
    console.error('Database error type:', devLog.safeErrorType(err));
    return res.status(HTTP_STATUS.SERVICE_UNAVAILABLE).json({
      success: false,
      message: 'Service temporarily unavailable',
    });
  }

  console.error('Unhandled error type:', devLog.safeErrorType(err));
  if (process.env.NODE_ENV === 'development') {
    // A source filename and line number are enough to trace a local failure without logging its message,
    // stack contents, request data, cookies, financial values, or configuration.
    console.error('Unhandled error source:', safeErrorOrigin(err));
  }
  return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json({
    success: false,
    message: 'Something went wrong. Please try again.',
  });
}
