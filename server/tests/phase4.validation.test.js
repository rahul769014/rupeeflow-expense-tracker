import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import app from '../src/app.js';
import { listCategoriesQuerySchema } from '../src/validators/categoryValidator.js';
import { dashboardSummaryQuerySchema } from '../src/validators/dashboardValidator.js';
import {
  createTransactionSchema,
  listTransactionsQuerySchema,
  parseStrictDate,
  updateTransactionSchema,
} from '../src/validators/transactionValidator.js';

describe('Phase 4 validation, auth guards, and exact decimal-string money parsing', () => {
  const prevJwtSecret = process.env.JWT_SECRET;

  beforeAll(() => {
    process.env.JWT_SECRET = 'test_jwt_secret_for_phase4_validation_suite_123456';
  });

  afterAll(() => {
    if (prevJwtSecret !== undefined) process.env.JWT_SECRET = prevJwtSecret;
    else delete process.env.JWT_SECRET;
  });

  it('rejects unauthenticated requests to all Phase 4 endpoints with 401', async () => {
    const fakeId = new mongoose.Types.ObjectId().toString();

    await request(app).get('/api/categories').expect(401);
    await request(app).get('/api/transactions').expect(401);
    await request(app).get(`/api/transactions/${fakeId}`).expect(401);
    await request(app).post('/api/transactions').send({}).expect(401);
    await request(app).patch(`/api/transactions/${fakeId}`).send({}).expect(401);
    await request(app).delete(`/api/transactions/${fakeId}`).expect(401);
    await request(app).get('/api/dashboard/summary').expect(401);
  });

  it('validates strict calendar dates and rejects invalid dates like Feb 31', () => {
    expect(parseStrictDate('2026-10-15')).toBeInstanceOf(Date);
    expect(parseStrictDate('2026-02-31')).toBeNull();
    expect(parseStrictDate('not-a-date')).toBeNull();
  });

  it('parses decimal-string rupee amounts cleanly to integer paise and rejects floats/invalid amounts', () => {
    const categoryId = new mongoose.Types.ObjectId().toString();

    const parsed = createTransactionSchema.parse({
      type: 'expense',
      amount: '19.99',
      categoryId,
      date: '2026-10-15',
    });
    expect(parsed.amountPaise).toBe(1999);
    expect(parsed.title).toBe('');
    expect(parsed.note).toBe('');
    expect(parsed.paymentMethod).toBeUndefined();

    // Reject numeric (non-string) amount at API boundary
    expect(() =>
      createTransactionSchema.parse({
        type: 'expense',
        amount: 640,
        categoryId,
        date: '2026-10-15',
      })
    ).toThrow();

    // Reject zero, negative, >2 decimals, and >₹100 Crore
    for (const badAmount of ['0', '0.00', '-10', '12.345', '1000000000.01']) {
      expect(() =>
        createTransactionSchema.parse({
          type: 'expense',
          amount: badAmount,
          categoryId,
          date: '2026-10-15',
        })
      ).toThrow();
    }
  });

  it('validates updateTransactionSchema, query filters, category query, and dashboard query', () => {
    expect(() => updateTransactionSchema.parse({})).toThrow();
    expect(() => listCategoriesQuerySchema.parse({ type: 'transfer' })).toThrow();
    expect(() => dashboardSummaryQuerySchema.parse({ month: '2026-13' })).toThrow();
    expect(() => dashboardSummaryQuerySchema.parse({ recentLimit: 11 })).toThrow();

    expect(() =>
      listTransactionsQuerySchema.parse({
        startDate: '2026-10-20',
        endDate: '2026-10-10',
      })
    ).toThrow();

    expect(() =>
      listTransactionsQuerySchema.parse({ sortBy: 'passwordHash' })
    ).toThrow();

    expect(() => listTransactionsQuerySchema.parse({ limit: 51 })).toThrow();
  });
});
