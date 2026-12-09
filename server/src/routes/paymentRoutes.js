import { Router } from 'express';
import {
  createOrder,
  getPaymentHistory,
  verifyPayment,
} from '../controllers/paymentController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { verifyCsrf } from '../middleware/csrfMiddleware.js';
import { validateRequest } from '../middleware/validateMiddleware.js';
import { verifyPaymentSchema } from '../validators/paymentValidator.js';

const router = Router();

router.use(requireAuth);

router.get('/history', getPaymentHistory);
router.post('/create-order', verifyCsrf, createOrder);
router.post('/verify', verifyCsrf, validateRequest({ body: verifyPaymentSchema }), verifyPayment);

export default router;
