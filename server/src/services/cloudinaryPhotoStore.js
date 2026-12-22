import { v2 as cloudinary } from 'cloudinary';
import { AppError } from '../utils/AppError.js';

function configure() {
  try {
    const url = new URL(process.env.CLOUDINARY_URL);
    if (url.protocol !== 'cloudinary:' || !url.username || !url.password ||
        !/^[a-z0-9_-]+$/i.test(url.hostname)) throw new Error();
    cloudinary.config({
      cloud_name: url.hostname,
      api_key: decodeURIComponent(url.username),
      api_secret: decodeURIComponent(url.password),
      secure: true,
    });
  } catch {
    throw new AppError('Profile photo service is unavailable.', 503);
  }
}

export async function storePhoto(publicId, bytes) {
  configure();
  try {
    const result = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream({
        public_id: publicId, asset_folder: 'rupeeflow/profile-photos',
        use_asset_folder_as_public_id_prefix: false, overwrite: false,
        resource_type: 'image', type: 'authenticated', format: 'webp', timeout: 20000,
      }, (error, result) => error ? reject(error) : resolve(result));
      stream.on('error', reject);
      stream.end(bytes);
    });
    if (result.public_id !== publicId || result.type !== 'authenticated' || !Number.isSafeInteger(result.version)) {
      throw new Error();
    }
    return { publicId, version: result.version };
  } catch {
    throw new AppError('Unable to upload the profile photo. Please try again.', 503);
  }
}

export async function readPhoto({ publicId, version }) {
  configure();
  try {
    const url = cloudinary.url(publicId, {
      resource_type: 'image', type: 'authenticated', version,
      format: 'webp', secure: true, sign_url: true,
    });
    const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error();
    const reader = response.body.getReader();
    const chunks = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 1024 * 1024) { await reader.cancel(); throw new Error(); }
      chunks.push(Buffer.from(value));
    }
    return Buffer.concat(chunks);
  } catch {
    throw new AppError('Unable to load the profile photo.', 503);
  }
}

export async function deletePhoto(publicId) {
  configure();
  try {
    const result = await cloudinary.uploader.destroy(publicId, {
      resource_type: 'image', type: 'authenticated', invalidate: true, timeout: 20000,
    });
    if (!['ok', 'not found'].includes(result.result)) throw new Error();
  } catch {
    throw new AppError('Unable to clean up the profile photo.', 503);
  }
}
