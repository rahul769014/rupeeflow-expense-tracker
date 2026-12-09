import { HTTP_STATUS } from '../constants/httpStatus.js';
import { getDashboardSummary } from '../services/dashboardService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getSummary = asyncHandler(async (req, res) => {
  const data = await getDashboardSummary(req.user.id, req.validated.query);

  return res.status(HTTP_STATUS.OK).json({
    success: true,
    data,
  });
});
