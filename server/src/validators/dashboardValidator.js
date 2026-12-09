import { z } from 'zod';

const MONTH_PARAM_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

export const dashboardSummaryQuerySchema = z.object({
  month: z
    .string()
    .trim()
    .regex(MONTH_PARAM_REGEX, 'Month must be in YYYY-MM format')
    .optional(),
  recentLimit: z.coerce
    .number()
    .int()
    .min(1, 'recentLimit must be at least 1')
    .max(10, 'recentLimit must not exceed 10')
    .optional()
    .default(6),
});
