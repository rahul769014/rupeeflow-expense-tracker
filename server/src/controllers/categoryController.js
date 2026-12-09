import { HTTP_STATUS } from '../constants/httpStatus.js';
import { listCategories } from '../services/categoryService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getCategories = asyncHandler(async (req, res) => {
  const { type } = req.validated.query;
  const categories = await listCategories(req.user.id, { type });

  return res.status(HTTP_STATUS.OK).json({
    success: true,
    data: { categories },
  });
});
