import { Router } from 'express';
import {
  getSavingsContributions, getSavingsGoals, patchSavingsContribution, patchSavingsGoal,
  postSavingsContribution, postSavingsGoal, removeSavingsContribution, removeSavingsGoal,
} from '../controllers/savingsGoalController.js';
import { requireAuth, requireSavingsGoalWriteAccess } from '../middleware/authMiddleware.js';
import { requireActivePro } from '../middleware/requireActivePro.js';
import { verifyCsrf } from '../middleware/csrfMiddleware.js';
import { validateRequest } from '../middleware/validateMiddleware.js';
import {
  contributionListQuery, createContributionBody, createSavingsGoalBody, deleteContributionBody, deleteGoalBody,
  idempotencyKeyHeader, savingsContributionParams, savingsGoalListQuery, savingsGoalParams,
  updateContributionBody, updateSavingsGoalBody,
} from '../validators/savingsGoalValidator.js';

const router = Router();
router.use(requireAuth, requireActivePro);

function validateIdempotencyKey(req, _res, next) {
  try {
    req.validated.idempotencyKey = idempotencyKeyHeader.parse(req.get('Idempotency-Key'));
    next();
  } catch (error) { next(error); }
}

router.get('/', validateRequest({ query: savingsGoalListQuery }), getSavingsGoals);
router.post('/', requireSavingsGoalWriteAccess, verifyCsrf, validateRequest({ body: createSavingsGoalBody }), postSavingsGoal);
router.patch('/:goalId', requireSavingsGoalWriteAccess, verifyCsrf,
  validateRequest({ params: savingsGoalParams, body: updateSavingsGoalBody }), patchSavingsGoal);
router.delete('/:goalId', requireSavingsGoalWriteAccess, verifyCsrf,
  validateRequest({ params: savingsGoalParams, body: deleteGoalBody }), removeSavingsGoal);

router.get('/:goalId/contributions', validateRequest({ params: savingsGoalParams, query: contributionListQuery }), getSavingsContributions);
router.post('/:goalId/contributions', requireSavingsGoalWriteAccess, verifyCsrf,
  validateRequest({ params: savingsGoalParams, body: createContributionBody }), validateIdempotencyKey, postSavingsContribution);
router.patch('/:goalId/contributions/:contributionId', requireSavingsGoalWriteAccess, verifyCsrf,
  validateRequest({ params: savingsContributionParams, body: updateContributionBody }), patchSavingsContribution);
router.delete('/:goalId/contributions/:contributionId', requireSavingsGoalWriteAccess, verifyCsrf,
  validateRequest({ params: savingsContributionParams, body: deleteContributionBody }), removeSavingsContribution);

export default router;
