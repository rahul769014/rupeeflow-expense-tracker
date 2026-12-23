import { z } from 'zod';

export const spendingReportQuery = z.object({
  period: z.enum(['month', 'year']),
  year: z.string().regex(/^\d{4}$/).transform(Number).refine(y => y >= 1900 && y <= 9998, 'Invalid year'),
  month: z.string().regex(/^(?:[1-9]|1[0-2])$/).transform(Number).optional(),
}).strict().superRefine((value, ctx) => {
  if (value.period === 'month' && value.month === undefined) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['month'], message: 'Month is required' });
  }
  if (value.period === 'year' && value.month !== undefined) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['month'], message: 'Month is not allowed for yearly reports' });
  }
});

export const spendingPdfExportQuery = z.object({
  period: z.enum(['month', 'year']),
  year: z.string().regex(/^\d{4}$/).transform(Number).refine(y => y >= 1900 && y <= 9998, 'Invalid year'),
  month: z.string().regex(/^(?:[1-9]|1[0-2])$/).transform(Number).optional(),
  comparison: z.enum(['none', 'previous', 'custom']).default('none'),
  startDate: z.string().refine(validDateOnly, 'Date must be a valid YYYY-MM-DD calendar date').optional(),
  endDate: z.string().refine(validDateOnly, 'Date must be a valid YYYY-MM-DD calendar date').optional(),
  compareStartDate: z.string().refine(validDateOnly, 'Date must be a valid YYYY-MM-DD calendar date').optional(),
  compareEndDate: z.string().refine(validDateOnly, 'Date must be a valid YYYY-MM-DD calendar date').optional(),
}).strict().superRefine((value, ctx) => {
  if (value.period === 'month' && value.month === undefined) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['month'], message: 'Month is required' });
  }
  if (value.period === 'year' && value.month !== undefined) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['month'], message: 'Month is not allowed for yearly reports' });
  }

  const dateKeys = ['startDate', 'endDate', 'compareStartDate', 'compareEndDate'];
  const suppliedDates = dateKeys.filter(key => value[key] !== undefined);
  if (value.comparison === 'custom' && suppliedDates.length !== dateKeys.length) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['comparison'], message: 'All custom comparison dates are required' });
  }
  if (value.comparison !== 'custom' && suppliedDates.length) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['comparison'], message: 'Custom dates require comparison=custom' });
  }
});

function validDateOnly(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const [, year, month, day] = match.map(Number);
  if (year < 1900 || year > 9998) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

const comparisonYear = z.string().regex(/^\d{4}$/).transform(Number)
  .refine(year => year >= 1900 && year <= 9998, 'Invalid year');
const comparisonMonth = z.string().regex(/^(?:[1-9]|1[0-2])$/).transform(Number);
const comparisonDate = z.string().refine(validDateOnly, 'Date must be a valid YYYY-MM-DD calendar date');

export const spendingComparisonQuery = z.discriminatedUnion('period', [
  z.object({ period: z.literal('month'), year: comparisonYear, month: comparisonMonth }).strict(),
  z.object({ period: z.literal('year'), year: comparisonYear }).strict(),
  z.object({
    period: z.literal('custom'), startDate: comparisonDate, endDate: comparisonDate,
    compareStartDate: comparisonDate, compareEndDate: comparisonDate,
  }).strict(),
]);
