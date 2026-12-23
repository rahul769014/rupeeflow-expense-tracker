import multer from 'multer';
import rateLimit from 'express-rate-limit';
import { MAX_PHOTO_BYTES } from '../services/profileImageService.js';
import { AppError } from '../utils/AppError.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_PHOTO_BYTES, files: 1, fields: 0, parts: 2 },
}).single('photo');

export function photoUpload(req, res, next) {
  if (!req.is('multipart/form-data')) return next(new AppError('Choose an image file.', 400));
  upload(req, res, error => {
    if (error) return next(new AppError(error.code === 'LIMIT_FILE_SIZE'
      ? 'Choose an image up to 5 MB.' : 'Invalid photo upload.', 400));
    if (!req.file?.buffer) return next(new AppError('Choose an image file.', 400));
    return next();
  });
}

export const photoRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === 'test' ? 100 : 20,
  keyGenerator: req => req.user.id,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, _res, next) => next(new AppError('Too many photo uploads. Please try later.', 429)),
});
