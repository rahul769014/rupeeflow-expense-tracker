/**
 * Returns validated runtime configuration derived from environment variables.
 */
export function getEnv() {
  const nodeEnv = process.env.NODE_ENV || 'development';
  const isProduction = nodeEnv === 'production';
  const rawSameSite = (process.env.COOKIE_SAME_SITE || 'lax').trim().toLowerCase();
  const nonProdSameSite = ['lax', 'strict', 'none'].includes(rawSameSite) ? rawSameSite : 'lax';
  const cookieSameSite = isProduction ? 'none' : nonProdSameSite;

  const rawClientUrl = process.env.CLIENT_URL?.trim() || 'http://localhost:5173';
  const clientOrigins = rawClientUrl
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  const clientUrl = clientOrigins[0] || 'http://localhost:5173';

  return {
    nodeEnv,
    isProduction,
    port: Number(process.env.PORT) || 5000,
    mongoUri: process.env.MONGO_URI?.trim() || '',
    jwtSecret: process.env.JWT_SECRET?.trim() || '',
    jwtExpiresIn: process.env.JWT_EXPIRES_IN?.trim() || '7d',
    clientUrl,
    clientOrigins: clientOrigins.length > 0 ? clientOrigins : ['http://localhost:5173'],
    cookieSameSite,
    razorpayKeyId: process.env.RAZORPAY_KEY_ID?.trim() || '',
    razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET?.trim() || '',
  };
}

/**
 * Ensures critical secrets and database settings exist before server startup.
 */
export function validateRequiredEnv() {
  const env = getEnv();
  const missing = [];

  if (!env.mongoUri) missing.push('MONGO_URI');
  if (!env.jwtSecret) missing.push('JWT_SECRET');

  if (missing.length > 0) {
    throw new Error(`Missing required environment variable(s): ${missing.join(', ')}`);
  }

  return env;
}
