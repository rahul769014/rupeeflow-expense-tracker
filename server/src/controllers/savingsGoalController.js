import { HTTP_STATUS } from '../constants/httpStatus.js';
import {
  createSavingsContribution, createSavingsGoal, deleteSavingsContribution, deleteSavingsGoal,
  listSavingsContributions, listSavingsGoals, updateSavingsContribution, updateSavingsGoal,
} from '../services/savingsGoalService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const noStore = res => res.set('Cache-Control', 'no-store');

export const getSavingsGoals = asyncHandler(async (req, res) => {
  const data = await listSavingsGoals(req.user.id, req.validated.query);
  noStore(res).status(HTTP_STATUS.OK).json({ success: true, data });
});

export const postSavingsGoal = asyncHandler(async (req, res) => {
  const goal = await createSavingsGoal(req.user.id, req.validated.body);
  noStore(res).status(HTTP_STATUS.CREATED).json({ success: true, message: 'Savings goal created', data: { goal } });
});

export const patchSavingsGoal = asyncHandler(async (req, res) => {
  const goal = await updateSavingsGoal(req.user.id, req.validated.params.goalId, req.validated.body);
  noStore(res).status(HTTP_STATUS.OK).json({ success: true, message: 'Savings goal updated', data: { goal } });
});

export const removeSavingsGoal = asyncHandler(async (req, res) => {
  const data = await deleteSavingsGoal(req.user.id, req.validated.params.goalId, req.validated.body.revision);
  noStore(res).status(HTTP_STATUS.OK).json({ success: true, message: 'Savings goal and contribution history deleted', data });
});

export const getSavingsContributions = asyncHandler(async (req, res) => {
  const data = await listSavingsContributions(req.user.id, req.validated.params.goalId, req.validated.query);
  noStore(res).status(HTTP_STATUS.OK).json({ success: true, data });
});

export const postSavingsContribution = asyncHandler(async (req, res) => {
  const data = await createSavingsContribution(req.user.id, req.validated.params.goalId, req.validated.body,
    req.validated.idempotencyKey);
  noStore(res).status(data.replayed ? HTTP_STATUS.OK : HTTP_STATUS.CREATED)
    .json({ success: true, message: data.replayed ? 'Contribution already recorded' : 'Contribution recorded', data });
});

export const patchSavingsContribution = asyncHandler(async (req, res) => {
  const data = await updateSavingsContribution(req.user.id, req.validated.params.goalId,
    req.validated.params.contributionId, req.validated.body);
  noStore(res).status(HTTP_STATUS.OK).json({ success: true, message: 'Contribution corrected', data });
});

export const removeSavingsContribution = asyncHandler(async (req, res) => {
  const data = await deleteSavingsContribution(req.user.id, req.validated.params.goalId,
    req.validated.params.contributionId, req.validated.body.revision);
  noStore(res).status(HTTP_STATUS.OK).json({ success: true, message: 'Contribution removed', data });
});
