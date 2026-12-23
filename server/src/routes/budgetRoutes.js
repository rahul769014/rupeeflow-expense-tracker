import { Router } from 'express';
import { getBudgets, patchBudget, postBudget, removeBudget } from '../controllers/budgetController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { requireActivePro } from '../middleware/requireActivePro.js';
import { verifyCsrf } from '../middleware/csrfMiddleware.js';
import { validateRequest } from '../middleware/validateMiddleware.js';
import { budgetIdParams, budgetPeriodQuery, createBudgetBody, updateBudgetBody } from '../validators/budgetValidator.js';

const router = Router();
router.use(requireAuth, requireActivePro);
router.get('/', validateRequest({ query: budgetPeriodQuery }), getBudgets);
router.post('/', verifyCsrf, validateRequest({ body: createBudgetBody }), postBudget);
router.patch('/:id', verifyCsrf, validateRequest({ params: budgetIdParams, body: updateBudgetBody }), patchBudget);
router.delete('/:id', verifyCsrf, validateRequest({ params: budgetIdParams }), removeBudget);
export default router;
