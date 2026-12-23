import { isIP } from 'node:net';

const PROXY_ALIASES = new Set(['loopback', 'linklocal', 'uniquelocal']);

function parseTrustProxy(raw) {
  const value = raw?.trim();
  if (!value) return null;
  if (/^\d+$/.test(value)) {
    const hops = Number(value);
    return Number.isSafeInteger(hops) && hops <= 8 ? hops : null;
  }
  const entries = value.split(',').map((entry) => entry.trim().toLowerCase());
  if (!entries.length || entries.some((entry) => {
    if (PROXY_ALIASES.has(entry)) return false;
    const [address, maskText, extra] = entry.split('/');
    const family = isIP(address);
    if (!family || extra !== undefined) return true;
    if (address === '0.0.0.0' && maskText === '0' || address === '::' && maskText === '0') return true;
    if (maskText === undefined) return false;
    if (!/^\d+$/.test(maskText)) return true;
    const mask = Number(maskText);
    return mask < 0 || mask > (family === 4 ? 32 : 128);
  })) return null;
  return entries;
}

function hasStrongProductionJwtSecret(secret) {
  const value = secret?.trim() || '';
  if (Buffer.byteLength(value, 'utf8') < 32 || new Set(value).size < 12) return false;
  return !/^(?:change.?me|your.?secret|example|password|default|secret)+$/i.test(value);
}

/**
 * Returns validated runtime configuration derived from environment variables.
 */
export function getEnv() {
  const nodeEnv = process.env.NODE_ENV || 'development';
  const isProduction = nodeEnv === 'production';
  const rawSameSite = (process.env.COOKIE_SAME_SITE || 'lax').trim().toLowerCase();
  const nonProdSameSite = ['lax', 'strict', 'none'].includes(rawSameSite) ? rawSameSite : 'lax';
  const cookieSameSite = isProduction ? 'none' : nonProdSameSite;

  const configuredClientUrl = process.env.CLIENT_URL?.trim() || '';
  const rawClientUrl = configuredClientUrl || (isProduction ? '' : 'http://localhost:5173');
  const clientOrigins = rawClientUrl
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  const clientUrl = clientOrigins[0] || '';
  const trustProxyRaw = process.env.TRUST_PROXY?.trim() || '';
  const trustProxy = trustProxyRaw ? parseTrustProxy(trustProxyRaw) : (isProduction ? null : false);

  return {
    nodeEnv,
    isProduction,
    port: Number(process.env.PORT) || 5000,
    mongoUri: process.env.MONGO_URI?.trim() || '',
    jwtSecret: process.env.JWT_SECRET?.trim() || '',
    jwtExpiresIn: process.env.JWT_EXPIRES_IN?.trim() || '7d',
    clientUrl,
    clientOrigins,
    clientUrlConfigured: Boolean(configuredClientUrl),
    trustProxy,
    trustProxyConfigured: Boolean(trustProxyRaw),
    trustProxyValid: trustProxyRaw ? trustProxy !== null : !isProduction,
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

  if (env.isProduction) {
    if (!env.clientUrlConfigured) missing.push('CLIENT_URL');
    if (!env.trustProxyConfigured) missing.push('TRUST_PROXY');
    if (!hasStrongProductionJwtSecret(env.jwtSecret)) missing.push('JWT_SECRET (must be a strong, randomly generated secret of at least 32 bytes)');
    if (process.env.MONEY_GUIDE_CHAT_INTERNAL_ENABLED?.trim().toLowerCase() === 'true') {
      missing.push('MONEY_GUIDE_CHAT_INTERNAL_ENABLED must be disabled in production');
    }
  }

  if (!env.trustProxyValid) missing.push('TRUST_PROXY (must be a bounded hop count or explicit trusted proxy address/range)');

  if (env.isProduction && env.clientUrlConfigured) {
    const invalidOrigin = env.clientOrigins.some((origin) => {
      try {
        const url = new URL(origin);
        return url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash || url.origin !== origin;
      } catch { return true; }
    });
    if (!env.clientOrigins.length || invalidOrigin) missing.push('CLIENT_URL (must contain explicit HTTPS origins only)');
  }

  if (missing.length > 0) {
    throw new Error(`Missing required environment variable(s): ${missing.join(', ')}`);
  }

  return env;
}
