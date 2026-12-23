import { HTTP_STATUS } from '../constants/httpStatus.js';
import { createBudget, deleteBudget, listBudgets, updateBudget } from '../services/budgetService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getBudgets = asyncHandler(async (req, res) => {
  const data = await listBudgets(req.user.id, req.validated.query);
  res.set('Cache-Control', 'no-store').status(HTTP_STATUS.OK).json({ success: true, data });
});

export const postBudget = asyncHandler(async (req, res) => {
  const budget = await createBudget(req.user.id, req.validated.body);
  res.set('Cache-Control', 'no-store').status(HTTP_STATUS.CREATED)
    .json({ success: true, message: 'Budget created successfully', data: { budget } });
});

export const patchBudget = asyncHandler(async (req, res) => {
  const budget = await updateBudget(req.user.id, req.validated.params.id, req.validated.body);
  res.set('Cache-Control', 'no-store').status(HTTP_STATUS.OK)
    .json({ success: true, message: 'Budget updated successfully', data: { budget } });
});

export const removeBudget = asyncHandler(async (req, res) => {
  const data = await deleteBudget(req.user.id, req.validated.params.id);
  res.set('Cache-Control', 'no-store').status(HTTP_STATUS.OK)
    .json({ success: true, message: 'Budget deleted successfully', data });
});
