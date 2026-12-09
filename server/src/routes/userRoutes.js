import { Router } from 'express';
import { changePassword, updateProfile } from '../controllers/userController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { verifyCsrf } from '../middleware/csrfMiddleware.js';
import { validateRequest } from '../middleware/validateMiddleware.js';
import { changePasswordSchema, updateProfileSchema } from '../validators/userValidator.js';

const router = Router();

router.use(requireAuth);

router.patch(
  '/profile',
  verifyCsrf,
  validateRequest({ body: updateProfileSchema }),
  updateProfile
);
router.patch(
  '/password',
  verifyCsrf,
  validateRequest({ body: changePasswordSchema }),
  changePassword
);

export default router;
