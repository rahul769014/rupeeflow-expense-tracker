import { Router } from 'express';
import {
  getCsrfToken,
  getMe,
  login,
  logout,
  register,
} from '../controllers/authController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { verifyCsrf } from '../middleware/csrfMiddleware.js';
import { authRateLimiter } from '../middleware/rateLimitMiddleware.js';
import { validateRequest } from '../middleware/validateMiddleware.js';
import { loginSchema, registerSchema } from '../validators/authValidator.js';

const router = Router();

router.get('/csrf-token', getCsrfToken);
router.get('/csrf', getCsrfToken);
router.post(
  '/register',
  authRateLimiter,
  verifyCsrf,
  validateRequest({ body: registerSchema }),
  register
);
router.post(
  '/login',
  authRateLimiter,
  verifyCsrf,
  validateRequest({ body: loginSchema }),
  login
);
router.post('/logout', requireAuth, verifyCsrf, logout);
router.get('/me', requireAuth, getMe);

export default router;
