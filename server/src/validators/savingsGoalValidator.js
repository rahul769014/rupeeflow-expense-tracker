import mongoose from 'mongoose';
import { z } from 'zod';
import { MAX_AMOUNT_PAISE, rupeesToPaise } from '../utils/money.js';

const objectId = z.string().refine(value => mongoose.Types.ObjectId.isValid(value), 'Invalid identifier format');
const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD').superRefine((value, ctx) => {
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (year < 1900 || date.toISOString().slice(0, 10) !== value) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Enter a valid calendar date' });
  }
}).transform(value => new Date(`${value}T00:00:00.000Z`));
const amountPaise = z.string().transform((value, ctx) => {
  try {
    const paise = rupeesToPaise(value);
    if (paise > MAX_AMOUNT_PAISE) throw new Error('Amount exceeds maximum allowed limit (₹100 Crore)');
    return paise;
  } catch (error) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: error.message });
    return z.NEVER;
  }
});
const note = z.string().trim().max(160, 'Note must not exceed 160 characters').optional();
const title = z.string().trim().min(1, 'Title is required').max(80, 'Title must not exceed 80 characters');
const goalFields = { title, targetAmount: amountPaise, targetDate: dateOnly.nullable().optional() };

export const createSavingsGoalBody = z.object(goalFields).strict()
  .transform(({ targetAmount, ...rest }) => ({ ...rest, targetPaise: targetAmount }));
export const updateSavingsGoalBody = z.object({
  title: title.optional(), targetAmount: amountPaise.optional(), targetDate: dateOnly.nullable().optional(),
  revision: z.number().int().nonnegative().safe(),
}).strict().refine(value => ['title', 'targetAmount', 'targetDate'].some(key => value[key] !== undefined),
  'Provide at least one field to update')
  .transform(({ targetAmount, ...rest }) => ({ ...rest, ...(targetAmount === undefined ? {} : { targetPaise: targetAmount }) }));
export const savingsGoalParams = z.object({ goalId: objectId }).strict();
export const savingsContributionParams = z.object({ goalId: objectId, contributionId: objectId }).strict();
export const createContributionBody = z.object({ amount: amountPaise, contributionDate: dateOnly.optional(), note })
  .strict().transform(({ amount, ...rest }) => ({ ...rest, amountPaise: amount }));
export const updateContributionBody = z.object({
  amount: amountPaise.optional(), contributionDate: dateOnly.optional(), note,
  revision: z.number().int().nonnegative().safe(),
}).strict().refine(value => ['amount', 'contributionDate', 'note'].some(key => value[key] !== undefined),
  'Provide a contribution field to update').transform(({ amount, ...rest }) => ({
  ...rest, ...(amount === undefined ? {} : { amountPaise: amount }),
}));
export const deleteContributionBody = z.object({ revision: z.number().int().nonnegative().safe() }).strict();
export const deleteGoalBody = z.object({ revision: z.number().int().nonnegative().safe() }).strict();
export const savingsGoalListQuery = z.object({ before: objectId.optional(), limit: z.string().regex(/^\d{1,2}$/).transform(Number).pipe(z.number().int().min(1).max(20)).default('20') }).strict();
export const contributionListQuery = z.object({ before: objectId.optional(), limit: z.string().regex(/^\d{1,2}$/).transform(Number).pipe(z.number().int().min(1).max(50)).default('20') }).strict();
export const idempotencyKeyHeader = z.string().uuid('A UUID Idempotency-Key header is required');
export { dateOnly };
