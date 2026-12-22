import mongoose from 'mongoose';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { connectDB } from '../src/config/db.js';

describe('database startup readiness', () => {
  afterEach(() => vi.restoreAllMocks());

  it('waits for a successful MongoDB ping before returning startup readiness', async () => {
    const command = vi.fn().mockResolvedValue({ ok: 1 });
    const connection = { connection: { db: { admin: () => ({ command }) }, host: '127.0.0.1', name: 'rupeeflow_test' } };
    const connect = vi.spyOn(mongoose, 'connect').mockResolvedValue(connection);

    await expect(connectDB()).resolves.toBe(connection);
    expect(connect).toHaveBeenCalledOnce();
    expect(command).toHaveBeenCalledOnce();
    expect(command).toHaveBeenCalledWith({ ping: 1 });
  });

  it('fails startup readiness if MongoDB does not answer the ping', async () => {
    const pingError = new Error('synthetic unavailable database');
    const command = vi.fn().mockRejectedValue(pingError);
    vi.spyOn(mongoose, 'connect').mockResolvedValue({ connection: {
      db: { admin: () => ({ command }) }, host: '127.0.0.1', name: 'rupeeflow_test',
    } });

    await expect(connectDB()).rejects.toBe(pingError);
    expect(command).toHaveBeenCalledWith({ ping: 1 });
  });
});
