import { HTTP_STATUS } from '../constants/httpStatus.js';
import {
  createProOrder,
  listUserPayments,
  verifyProPayment,
} from '../services/paymentService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const createOrder = asyncHandler(async (req, res) => {
  const orderPayload = await createProOrder(req.user.id);

  return res.status(HTTP_STATUS.CREATED).json({
    success: true,
    message: 'Razorpay order created',
    data: orderPayload,
  });
});

export const verifyPayment = asyncHandler(async (req, res) => {
  const result = await verifyProPayment(req.user.id, req.validated.body);

  return res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Welcome to RupeeFlow Pro!',
    data: result,
  });
});

export const getPaymentHistory = asyncHandler(async (req, res) => {
  const payments = await listUserPayments(req.user.id);

  return res.status(HTTP_STATUS.OK).json({
    success: true,
    data: { payments },
  });
});
