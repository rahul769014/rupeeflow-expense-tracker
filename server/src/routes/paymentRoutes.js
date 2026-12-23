import { Router } from 'express';
import {
  createOrder,
  getPaymentHistory,
  reconcilePayment,
  verifyPayment,
} from '../controllers/paymentController.js';
import { requireAuth, requireFullAccount } from '../middleware/authMiddleware.js';
import { verifyCsrf } from '../middleware/csrfMiddleware.js';
import { validateRequest } from '../middleware/validateMiddleware.js';
import {
  paymentOrderParamsSchema,
  reconcilePaymentSchema,
  verifyPaymentSchema,
} from '../validators/paymentValidator.js';

const router = Router();

router.use(requireAuth);

router.get('/history', getPaymentHistory);
router.post('/create-order', requireFullAccount, verifyCsrf, createOrder);
router.post('/verify', requireFullAccount, verifyCsrf, validateRequest({ body: verifyPaymentSchema }), verifyPayment);
router.post(
  '/:orderId/reconcile',
  requireFullAccount,
  verifyCsrf,
  validateRequest({ params: paymentOrderParamsSchema, body: reconcilePaymentSchema }),
  reconcilePayment
);

export default router;
