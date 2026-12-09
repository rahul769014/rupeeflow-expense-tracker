import { Router } from 'express';
import {
  getTransaction,
  getTransactions,
  patchTransaction,
  postTransaction,
  removeAllTransactions,
  removeTransaction,
} from '../controllers/transactionController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { verifyCsrf } from '../middleware/csrfMiddleware.js';
import { validateRequest } from '../middleware/validateMiddleware.js';
import {
  createTransactionSchema,
  listTransactionsQuerySchema,
  transactionIdParamSchema,
  updateTransactionSchema,
} from '../validators/transactionValidator.js';

const router = Router();

router.use(requireAuth);

router.get('/', validateRequest({ query: listTransactionsQuerySchema }), getTransactions);
router.delete('/', verifyCsrf, removeAllTransactions);
router.get('/:id', validateRequest({ params: transactionIdParamSchema }), getTransaction);
router.post(
  '/',
  verifyCsrf,
  validateRequest({ body: createTransactionSchema }),
  postTransaction
);
router.patch(
  '/:id',
  verifyCsrf,
  validateRequest({ params: transactionIdParamSchema, body: updateTransactionSchema }),
  patchTransaction
);
router.delete(
  '/:id',
  verifyCsrf,
  validateRequest({ params: transactionIdParamSchema }),
  removeTransaction
);

export default router;
