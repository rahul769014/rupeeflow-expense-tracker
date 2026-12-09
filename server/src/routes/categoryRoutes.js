import { Router } from 'express';
import { getCategories } from '../controllers/categoryController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { validateRequest } from '../middleware/validateMiddleware.js';
import { listCategoriesQuerySchema } from '../validators/categoryValidator.js';

const router = Router();

router.use(requireAuth);

router.get('/', validateRequest({ query: listCategoriesQuerySchema }), getCategories);

export default router;
