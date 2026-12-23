import { asyncHandler } from '../utils/asyncHandler.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { getMoneyGuideGuidance } from '../services/moneyGuideService.js';

export const postMoneyGuideGuidance = asyncHandler(async (req, res) => {
  const data = await getMoneyGuideGuidance(req.user.id, req.validated.body);
  return res.status(HTTP_STATUS.OK).set('Cache-Control', 'no-store').json({ success: true, data });
});
