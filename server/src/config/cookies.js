import { getEnv } from './env.js';

export const TOKEN_COOKIE_NAME = 'token';
export const CSRF_COOKIE_NAME = 'csrfToken';

const DURATION_MULTIPLIERS = Object.freeze({
  s: 1000,
  m: 60 * 1000,
  h: 60 * 60 * 1000,
  d: 24 * 60 * 60 * 1000,
});

const DEFAULT_COOKIE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Parses JWT_EXPIRES_IN (e.g., "7d", "12h", "3600") into milliseconds for cookie maxAge.
 * @param {string} expiresIn
 * @returns {number}
 */
export function parseDurationToMs(expiresIn) {
  if (!expiresIn) return DEFAULT_COOKIE_MAX_AGE_MS;

  if (/^\d+$/.test(expiresIn)) {
    return Number(expiresIn) * 1000;
  }

  const match = /^(\d+)([smhd])$/i.exec(expiresIn.trim());
  if (!match) return DEFAULT_COOKIE_MAX_AGE_MS;

  const amount = Number(match[1]);
  const unit = match[2].toLowerCase();
  return amount * DURATION_MULTIPLIERS[unit];
}

export function getAuthCookieOptions() {
  const { isProduction, cookieSameSite, jwtExpiresIn } = getEnv();
  const sameSite = isProduction ? 'none' : cookieSameSite;

  return {
    httpOnly: true,
    secure: isProduction ? true : sameSite === 'none',
    sameSite,
    path: '/',
    maxAge: parseDurationToMs(jwtExpiresIn),
  };
}

export function getCsrfCookieOptions() {
  const { isProduction, cookieSameSite, jwtExpiresIn } = getEnv();
  const sameSite = isProduction ? 'none' : cookieSameSite;

  return {
    httpOnly: false,
    secure: isProduction ? true : sameSite === 'none',
    sameSite,
    path: '/',
    maxAge: parseDurationToMs(jwtExpiresIn),
  };
}

export function setAuthCookie(res, token) {
  res.cookie(TOKEN_COOKIE_NAME, token, getAuthCookieOptions());
}

export function setCsrfCookie(res, csrfToken) {
  res.cookie(CSRF_COOKIE_NAME, csrfToken, getCsrfCookieOptions());
}

export function clearAuthCookie(res) {
  const { maxAge: _ignored, ...clearOptions } = getAuthCookieOptions();
  res.clearCookie(TOKEN_COOKIE_NAME, clearOptions);
}
