import cors from 'cors';
import { getEnv } from './env.js';

/**
 * Configures strict explicit-origin CORS with credential support for HttpOnly cookies.
 */
export function createCorsMiddleware() {
  return cors({
    origin(origin, callback) {
      const { clientOrigins } = getEnv();

      // Allow non-browser/same-origin requests without an Origin header (e.g. health checks, Supertest)
      if (!origin || clientOrigins.includes(origin.replace(/\/+$/, ''))) {
        return callback(null, true);
      }

      return callback(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'X-CSRF-Token', 'X-XSRF-Token'],
  });
}
