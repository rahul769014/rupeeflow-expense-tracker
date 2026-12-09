import jwt from 'jsonwebtoken';
import { getEnv } from '../config/env.js';

/**
 * Signs a minimal JWT containing only the userId subject claim.
 * @param {string} userId
 * @returns {string}
 */
export function signAccessToken(userId) {
  const { jwtSecret, jwtExpiresIn } = getEnv();
  if (!jwtSecret) {
    throw new Error('JWT_SECRET is not configured');
  }

  return jwt.sign({ userId: String(userId) }, jwtSecret, {
    expiresIn: jwtExpiresIn,
  });
}

/**
 * Verifies a signed JWT and returns its decoded payload.
 * @param {string} token
 * @returns {{ userId: string, iat: number, exp: number }}
 */
export function verifyAccessToken(token) {
  const { jwtSecret } = getEnv();
  if (!jwtSecret) {
    throw new Error('JWT_SECRET is not configured');
  }

  return jwt.verify(token, jwtSecret);
}
