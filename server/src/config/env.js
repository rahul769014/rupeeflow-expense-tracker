/**
 * Returns validated runtime configuration derived from environment variables.
 */
export function getEnv() {
  const nodeEnv = process.env.NODE_ENV || 'development';
  const isProduction = nodeEnv === 'production';
  const defaultSameSite = isProduction ? 'none' : 'lax';
  const sameSiteRaw = (process.env.COOKIE_SAME_SITE || defaultSameSite).trim().toLowerCase();
  const cookieSameSite = ['lax', 'strict', 'none'].includes(sameSiteRaw)
    ? sameSiteRaw
    : defaultSameSite;

  return {
    nodeEnv,
    isProduction,
    port: Number(process.env.PORT) || 5000,
    mongoUri: process.env.MONGO_URI?.trim() || '',
    jwtSecret: process.env.JWT_SECRET?.trim() || '',
    jwtExpiresIn: process.env.JWT_EXPIRES_IN?.trim() || '7d',
    clientUrl: (process.env.CLIENT_URL?.trim() || 'http://localhost:5173').replace(/\/+$/, ''),
    cookieSameSite,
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
