import { HTTP_STATUS } from '../constants/httpStatus.js';
import {
  createProOrder,
  listUserPayments,
  reconcileProPayment,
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
    message: result.status === 'paid' ? 'Payment verified' : 'Payment status checked',
    data: result,
  });
});

export const reconcilePayment = asyncHandler(async (req, res) => {
  const result = await reconcileProPayment(
    req.user.id,
    req.validated.params.orderId,
    req.validated.body.checkoutClosed
  );

  return res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Payment status checked',
    data: result,
  });
});

export const getPaymentHistory = asyncHandler(async (req, res) => {
  const data = await listUserPayments(req.user.id);

  return res.status(HTTP_STATUS.OK).json({
    success: true,
    data,
  });
});
