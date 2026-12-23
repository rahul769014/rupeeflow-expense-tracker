import { Router } from 'express';
import {
  getTransaction,
  getDeletedTransactions,
  getTransactionHistory,
  postRestoreTransaction,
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
  transactionRevisionSchema,
  transactionRevisionQuery,
  updateTransactionSchema,
} from '../validators/transactionValidator.js';

const router = Router();

router.use(requireAuth);

router.get('/', validateRequest({ query: listTransactionsQuerySchema }), getTransactions);
router.get('/recently-deleted', validateRequest({ query: listTransactionsQuerySchema }), getDeletedTransactions);
router.get('/:id/history', validateRequest({ params: transactionIdParamSchema }), getTransactionHistory);
router.post('/:id/restore', verifyCsrf,
  validateRequest({ params: transactionIdParamSchema, body: transactionRevisionSchema }), postRestoreTransaction);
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
  validateRequest({ params: transactionIdParamSchema, query: transactionRevisionQuery }),
  removeTransaction
);

export default router;
