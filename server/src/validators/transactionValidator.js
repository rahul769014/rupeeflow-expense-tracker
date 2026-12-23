import mongoose from 'mongoose';
import { z } from 'zod';
import { rupeesToPaise } from '../utils/money.js';

const DATE_ONLY_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_DATETIME_REGEX = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|[+-](\d{2}):(\d{2}))$/;

function validCalendarDate(year, month, day) {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

// Validate the written calendar and clock components before Date can normalize them.
export function parseStrictDate(value, options = {}) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  const day = DATE_ONLY_REGEX.exec(trimmed);
  if (day) {
    const [, y, m, d] = day.map(Number);
    if (!validCalendarDate(y, m, d)) return null;
    const date = new Date(0);
    date.setUTCFullYear(y, m - 1, d);
    date.setUTCHours(options.endOfDay ? 23 : 0, options.endOfDay ? 59 : 0, options.endOfDay ? 59 : 0, options.endOfDay ? 999 : 0);
    return date;
  }
  const stamp = ISO_DATETIME_REGEX.exec(trimmed);
  if (!stamp) return null;
  const [, y, m, d, h, minute, second, , zone, offsetH, offsetM] = stamp;
  if (!validCalendarDate(+y, +m, +d) || +h > 23 || +minute > 59 || +(second || 0) > 59 ||
      (zone !== 'Z' && (+offsetH > 23 || +offsetM > 59))) return null;
  const date = new Date(trimmed);
  return Number.isNaN(date.getTime()) ? null : date;
}

const objectIdSchema = z
  .string({ error: (issue) => issue.input === undefined ? 'Identifier is required' : undefined })
  .trim()
  .refine((val) => mongoose.Types.ObjectId.isValid(val), 'Invalid identifier format');

const amountStringToPaiseSchema = z
  .string({ error: (issue) => issue.input === undefined ? 'Amount is required' : undefined })
  .superRefine((val, ctx) => {
    try {
      rupeesToPaise(val);
    } catch (err) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: err.message,
      });
    }
  })
  .transform((val) => rupeesToPaise(val));

const transactionDateSchema = z
  .string({ error: (issue) => issue.input === undefined ? 'Date is required' : undefined })
  .superRefine((val, ctx) => {
    if (!parseStrictDate(val)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Date must be a valid ISO date (YYYY-MM-DD or ISO-8601)',
      });
    }
  })
  .transform((val) => parseStrictDate(val));

const titleSchema = z
  .string()
  .trim()
  .max(120, 'Title must not exceed 120 characters');

const noteSchema = z
  .string()
  .trim()
  .max(500, 'Note must not exceed 500 characters');

const paymentMethodSchema = z.union([
  z.enum(['Cash', 'Digital / UPI'], {
    error: 'Payment method must be Cash or Digital / UPI',
  }),
  z.literal(''),
  z.null(),
]);

export const transactionIdParamSchema = z.object({
  id: objectIdSchema,
});

const revisionSchema = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).optional();
export const transactionRevisionSchema = z.object({ revision: revisionSchema });
export const transactionRevisionQuery = z.object({
  revision: z.coerce.number().int().min(0).max(Number.MAX_SAFE_INTEGER).optional(),
});

export const createTransactionSchema = z
  .object({
    type: z.enum(['income', 'expense'], {
      error: (issue) => issue.input === undefined
        ? 'Transaction type is required'
        : 'Transaction type must be income or expense',
    }),
    title: titleSchema.optional().default(''),
    amount: amountStringToPaiseSchema,
    categoryId: objectIdSchema,
    date: transactionDateSchema,
    paymentMethod: paymentMethodSchema.optional(),
    note: noteSchema.optional().default(''),
  })
  .transform(({ amount, paymentMethod, ...rest }) => ({
    ...rest,
    amountPaise: amount,
    paymentMethod: paymentMethod === '' || paymentMethod === null ? undefined : paymentMethod,
  }));

export const updateTransactionSchema = z
  .object({
    revision: revisionSchema,
    type: z
      .enum(['income', 'expense'], {
        error: 'Transaction type must be income or expense',
      })
      .optional(),
    title: titleSchema.optional(),
    amount: amountStringToPaiseSchema.optional(),
    categoryId: objectIdSchema.optional(),
    date: transactionDateSchema.optional(),
    paymentMethod: paymentMethodSchema.optional(),
    note: noteSchema.optional(),
  })
  .refine(
    (data) =>
      data.type !== undefined ||
      data.title !== undefined ||
      data.amount !== undefined ||
      data.categoryId !== undefined ||
      data.date !== undefined ||
      data.paymentMethod !== undefined ||
      data.note !== undefined,
    { message: 'At least one updatable field is required' }
  )
  .transform(({ amount, ...rest }) => {
    const mapped = { ...rest };
    if (amount !== undefined) {
      mapped.amountPaise = amount;
    }
    return mapped;
  });

export const listTransactionsQuerySchema = z
  .object({
    type: z
      .enum(['income', 'expense'], {
        error: 'Transaction type must be income or expense',
      })
      .optional(),
    categoryId: objectIdSchema.optional(),
    paymentMethod: z
      .enum(['Cash', 'Digital / UPI'], {
        error: 'Payment method must be Cash or Digital / UPI',
      })
      .optional(),
    search: z.string().trim().max(100, 'Search query must not exceed 100 characters').optional(),
    startDate: z
      .string()
      .superRefine((val, ctx) => {
        if (!parseStrictDate(val)) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Invalid startDate' });
        }
      })
      .transform((val) => parseStrictDate(val))
      .optional(),
    endDate: z
      .string()
      .superRefine((val, ctx) => {
        if (!parseStrictDate(val, { endOfDay: true })) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Invalid endDate' });
        }
      })
      .transform((val) => parseStrictDate(val, { endOfDay: true }))
      .optional(),
    sortBy: z.enum(['date', 'amountPaise', 'createdAt']).optional().default('date'),
    sortOrder: z.enum(['asc', 'desc']).optional().default('desc'),
    page: z.coerce.number().int().min(1, 'Page must be at least 1').optional().default(1),
    limit: z.coerce
      .number()
      .int()
      .min(1, 'Limit must be at least 1')
      .max(50, 'Limit must not exceed 50')
      .optional()
      .default(10),
  })
  .refine(
    (data) => !data.startDate || !data.endDate || data.startDate <= data.endDate,
    { message: 'startDate must be before or equal to endDate', path: ['startDate'] }
  );
