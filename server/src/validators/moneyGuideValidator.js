import { z } from 'zod';
import { rupeesToPaise } from '../utils/money.js';

const amount = z.string().trim().max(13).superRefine((value, ctx) => {
  try { rupeesToPaise(value); } catch (error) { ctx.addIssue({ code: z.ZodIssueCode.custom, message: error.message }); }
});
const schema = z.object({
  tool: z.enum(['askAi', 'spendingInsights', 'budgetPlanner', 'purchaseAssistant', 'savingsPlanner', 'monthlyReview']),
  amount: amount.optional(),
  comparisonAmount: amount.optional(),
  months: z.number().int().min(1).max(120).optional(),
  question: z.string().trim().min(1).max(300).optional(),
}).strict().superRefine((value, ctx) => {
  const needsAmount = ['budgetPlanner', 'purchaseAssistant', 'savingsPlanner'].includes(value.tool);
  if (needsAmount && value.amount === undefined) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['amount'], message: 'Amount is required for this tool' });
  if (value.tool === 'savingsPlanner' && value.months === undefined) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['months'], message: 'A savings timeline is required' });
  if (value.tool === 'askAi' && value.question === undefined) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['question'], message: 'A question is required' });
  if (value.tool !== 'savingsPlanner' && value.months !== undefined) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['months'], message: 'Timeline is only used by the Savings Planner' });
  if (value.tool !== 'askAi' && value.question !== undefined) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['question'], message: 'Question is only used by Ask AI' });
  if (!needsAmount && value.amount !== undefined) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['amount'], message: 'Amount is not used by this tool' });
  if (value.tool !== 'purchaseAssistant' && value.comparisonAmount !== undefined) ctx.addIssue({
    code: z.ZodIssueCode.custom, path: ['comparisonAmount'], message: 'A second amount is only used for purchase comparisons',
  });
  if (value.tool === 'purchaseAssistant' && value.comparisonAmount !== undefined && value.amount !== undefined) {
    try {
      if (rupeesToPaise(value.comparisonAmount) === rupeesToPaise(value.amount)) ctx.addIssue({
        code: z.ZodIssueCode.custom, path: ['comparisonAmount'], message: 'Choose two different purchase amounts to compare',
      });
    } catch { /* The amount schema reports invalid values. */ }
  }
});

export const moneyGuideRequestSchema = schema.transform(value => ({
  tool: value.tool,
  ...(value.amount === undefined ? {} : { amountPaise: rupeesToPaise(value.amount) }),
  ...(value.comparisonAmount === undefined ? {} : { comparisonAmountPaise: rupeesToPaise(value.comparisonAmount) }),
  ...(value.months === undefined ? {} : { months: value.months }),
  ...(value.question === undefined ? {} : { question: value.question }),
}));
