import jwt from 'jsonwebtoken';
import { getEnv } from '../config/env.js';

/**
 * Signs a JWT containing the user ID and current session version.
 * @param {string} userId
 * @returns {string}
 */
export function signAccessToken(userId, sessionVersion = 0) {
  const { jwtSecret, jwtExpiresIn } = getEnv();
  if (!jwtSecret) {
    throw new Error('JWT_SECRET is not configured');
  }

  return jwt.sign({ userId: String(userId), sessionVersion }, jwtSecret, {
    expiresIn: jwtExpiresIn,
  });
}

/**
 * Verifies a signed JWT and returns its decoded payload.
 * @param {string} token
 * @returns {{ userId: string, iat: number, exp: number }}
 */
// Existing users may predate the version field. Only version zero matches missing values.
export function sessionVersionMatch(version) {
  return version === 0 ? { $or: [{ sessionVersion: 0 }, { sessionVersion: { $exists: false } }] } : { sessionVersion: version };
}

/** Verify a signed JWT and return its decoded payload. */
export function verifyAccessToken(token) {
  const { jwtSecret } = getEnv();
  if (!jwtSecret) {
    throw new Error('JWT_SECRET is not configured');
  }

  return jwt.verify(token, jwtSecret, { algorithms: ['HS256'] });
}
