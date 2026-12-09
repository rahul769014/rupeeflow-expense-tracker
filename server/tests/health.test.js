import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../src/app.js';
import { connectDB } from '../src/config/db.js';

describe('Health endpoint and DB config checks', () => {
  it('returns 503 on GET /api/health when MongoDB is disconnected', async () => {
    const res = await request(app).get('/api/health');

    expect(res.status).toBe(503);
    expect(res.body).toEqual({
      success: false,
      message: 'Service temporarily unavailable',
    });
  });

  it('rejects connectDB when MONGO_URI is missing', async () => {
    const prev = process.env.MONGO_URI;
    delete process.env.MONGO_URI;

    await expect(connectDB()).rejects.toThrow('MONGO_URI is not configured in server/.env');

    if (prev !== undefined) {
      process.env.MONGO_URI = prev;
    }
  });
});
