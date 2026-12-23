import mongoose from 'mongoose';
import { z } from 'zod';
import { MAX_AMOUNT_PAISE, rupeesToPaise } from '../utils/money.js';

const yearSchema = z.union([z.string().regex(/^\d{4}$/).transform(Number), z.number().int()])
  .refine(year => year >= 1900 && year <= 9998, 'Invalid year');
const monthSchema = z.union([z.string().regex(/^(?:[1-9]|1[0-2])$/).transform(Number), z.number().int().min(1).max(12)]);
const idSchema = z.string().refine(value => mongoose.Types.ObjectId.isValid(value), 'Invalid identifier format');
const amountSchema = z.string().superRefine((value, ctx) => {
  try {
    const paise = rupeesToPaise(value);
    if (paise > MAX_AMOUNT_PAISE) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Budget limit exceeds maximum allowed amount' });
  } catch (error) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: error.message });
  }
}).transform(rupeesToPaise);

export const budgetPeriodQuery = z.object({ year: yearSchema, month: monthSchema }).strict();
export const createBudgetBody = z.object({
  categoryId: idSchema,
  year: yearSchema,
  month: monthSchema,
  limitAmount: amountSchema,
}).strict().transform(({ limitAmount, ...rest }) => ({ ...rest, limitPaise: limitAmount }));
export const updateBudgetBody = z.object({ limitAmount: amountSchema }).strict()
  .transform(({ limitAmount }) => ({ limitPaise: limitAmount }));
export const budgetIdParams = z.object({ id: idSchema }).strict();
