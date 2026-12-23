import { z } from 'zod';

export const verifyPaymentSchema = z
  .object({
    razorpay_order_id: z
      .string({ error: (issue) => issue.input === undefined ? 'razorpay_order_id is required' : undefined })
      .trim()
      .min(1, 'razorpay_order_id is required'),
    razorpay_payment_id: z
      .string({ error: (issue) => issue.input === undefined ? 'razorpay_payment_id is required' : undefined })
      .trim()
      .min(1, 'razorpay_payment_id is required'),
    razorpay_signature: z
      .string({ error: (issue) => issue.input === undefined ? 'razorpay_signature is required' : undefined })
      .trim()
      .min(1, 'razorpay_signature is required'),
  })
  .strict();

export const paymentOrderParamsSchema = z.object({
  orderId: z.string().trim().min(1).max(128).regex(/^order_[a-zA-Z0-9_-]+$/),
}).strict();

export const reconcilePaymentSchema = z.object({
  checkoutClosed: z.boolean().optional().default(false),
}).strict();
