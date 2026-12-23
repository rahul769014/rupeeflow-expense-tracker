import sharp from 'sharp';
import { AppError } from '../utils/AppError.js';

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

export async function processProfileImage(buffer) {
  if (!Buffer.isBuffer(buffer) || !buffer.length || buffer.length > MAX_PHOTO_BYTES) {
    throw new AppError('Choose an image up to 5 MB.', 400);
  }
  try {
    const image = sharp(buffer, { limitInputPixels: 4096 * 4096, failOn: 'error' });
    const meta = await image.metadata();
    if (!['jpeg', 'png', 'webp'].includes(meta.format) || !meta.width || !meta.height ||
        meta.width > 4096 || meta.height > 4096 || (meta.pages || 1) > 1) {
      throw new Error('Unsupported image');
    }
    // Sharp strips metadata by default. Decode and re-encode before storage.
    return await image.rotate().resize(256, 256, { fit: 'cover' }).webp({ quality: 85 }).toBuffer();
  } catch {
    throw new AppError('Use a valid, still JPEG, PNG or WebP image up to 4096 × 4096 pixels.', 400);
  }
}
