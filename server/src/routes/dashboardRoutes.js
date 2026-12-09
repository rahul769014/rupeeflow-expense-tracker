import { Router } from 'express';
import { getSummary } from '../controllers/dashboardController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { validateRequest } from '../middleware/validateMiddleware.js';
import { dashboardSummaryQuerySchema } from '../validators/dashboardValidator.js';

const router = Router();

router.use(requireAuth);

router.get('/summary', validateRequest({ query: dashboardSummaryQuerySchema }), getSummary);

export default router;
