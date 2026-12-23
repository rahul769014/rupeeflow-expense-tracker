import { Router } from 'express';
import { changePassword, updateProfile } from '../controllers/userController.js';
import { downloadPhoto, removePhoto, uploadPhoto } from '../controllers/profilePhotoController.js';
import { photoUpload, photoRateLimit } from '../middleware/photoUploadMiddleware.js';
import { requireAuth, requireFullAccount } from '../middleware/authMiddleware.js';
import { verifyCsrf } from '../middleware/csrfMiddleware.js';
import { validateRequest } from '../middleware/validateMiddleware.js';
import { changePasswordSchema, updateProfileSchema } from '../validators/userValidator.js';

const router = Router();

router.use(requireAuth);
router.get('/profile-photo', downloadPhoto);
router.use(requireFullAccount);

router.post('/profile-photo', verifyCsrf, photoRateLimit, photoUpload, uploadPhoto);
router.delete('/profile-photo', verifyCsrf, removePhoto);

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
