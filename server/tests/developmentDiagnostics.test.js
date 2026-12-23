import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import express from 'express';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import devLog from '../../scripts/local-dev-log.cjs';
import { requestDiagnostics } from '../src/middleware/requestDiagnostics.js';
import { appendGeminiTestResult, formatGeminiTestResult } from '../../scripts/gemini-test-report.cjs';

let tempDir;
let previousEnv;
beforeEach(() => {
  previousEnv = { nodeEnv: process.env.NODE_ENV, logDir: process.env.RUPEEFLOW_DEV_LOG_DIR };
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rupeeflow-diag-'));
  process.env.NODE_ENV = 'development';
  process.env.RUPEEFLOW_DEV_LOG_DIR = tempDir;
});
afterEach(() => {
  if (previousEnv.nodeEnv === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = previousEnv.nodeEnv;
  if (previousEnv.logDir === undefined) delete process.env.RUPEEFLOW_DEV_LOG_DIR; else process.env.RUPEEFLOW_DEV_LOG_DIR = previousEnv.logDir;
  fs.rmSync(tempDir, { recursive: true, force: true });
});
describe('development diagnostics', () => {
  it('records failed API route, timestamp, status and correlation ID without request data', async () => {
    const app = express();
    app.use(requestDiagnostics);
    app.post('/api/auth/login', (_req, res) => res.status(503).json({ success: false, message: 'Unavailable' }));
    const response = await request(app).post('/api/auth/login').send({ email: 'person@example.test', password: 'DoNotLog123' });
    expect(response.status).toBe(503);
    expect(response.headers['x-request-id']).toMatch(/^[a-f0-9-]{36}$/i);
    const entries = fs.readFileSync(path.join(tempDir, devLog.LOG_NAME), 'utf8').trim().split(/\r?\n/).map(JSON.parse);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ event: 'api_request_failed', requestId: response.headers['x-request-id'],
      method: 'POST', route: '/api/auth/login', status: 503 });
    expect(entries[0].at).toBeTruthy();
    expect(JSON.stringify(entries)).not.toContain('DoNotLog123');
    expect(JSON.stringify(entries)).not.toContain('person@example.test');
  });
  it('records backend restarts within a launcher run', () => {
    const runId = 'a'.repeat(32);
    devLog.recordBackendStartup(runId);
    devLog.recordBackendStartup(runId);
    const entries = fs.readFileSync(path.join(tempDir, devLog.LOG_NAME), 'utf8').trim().split(/\r?\n/).map(JSON.parse);
    expect(entries.map(entry => entry.event)).toEqual(['backend_start', 'backend_restart']);
  });
  it('rotates logs and expires old backups', () => {
    const active = path.join(tempDir, devLog.LOG_NAME);
    fs.writeFileSync(active, 'x'.repeat(devLog.MAX_BYTES));
    devLog.writeEvent('launcher_start', { runId: 'a'.repeat(32) });
    expect(fs.statSync(path.join(tempDir, devLog.LOG_NAME + '.1')).size).toBe(devLog.MAX_BYTES);
    fs.writeFileSync(path.join(tempDir, devLog.LOG_NAME + '.3'), 'stale');
    const old = new Date(Date.now() - devLog.MAX_AGE_MS - 1000);
    fs.utimesSync(path.join(tempDir, devLog.LOG_NAME + '.3'), old, old);
    devLog.writeEvent('launcher_start', { runId: 'a'.repeat(32) });
    expect(fs.existsSync(path.join(tempDir, devLog.LOG_NAME + '.3'))).toBe(false);
    fs.writeFileSync(active, 'expired-active');
    fs.utimesSync(active, old, old);
    devLog.writeEvent('launcher_start', { runId: 'a'.repeat(32) });
    expect(fs.readFileSync(active, 'utf8')).not.toContain('expired-active');
  });
  it('writes only sanitized Gemini metrics directly to the report', () => {
    const report = path.join(tempDir, '41.md');
    fs.writeFileSync(report, '# Test\n');
    const result = { scenario: 'server-owned-fictional', model: 'gemini-3.5-flash-lite', attempts: 1,
      turns: [{ httpStatus: 200, latencyMs: 123, promptTokens: 10, candidateTokens: 5, pointwiseValid: true, fallback: false }],
      calculationAccurate: true, contextualUnderstanding: true };
    expect(appendGeminiTestResult(result, report)).toBe(true);
    expect(fs.readFileSync(report, 'utf8')).toContain('123 ms');
    const partial = formatGeminiTestResult({ ...result, turns: [{ httpStatus: null, latencyMs: null,
      promptTokens: null, candidateTokens: null, pointwiseValid: true, fallback: false }] });
    expect(partial).toContain('latency not captured');
    expect(partial).toContain('token usage not captured');
    expect(() => formatGeminiTestResult({ ...result, apiKey: 'secret' })).toThrow(/Invalid result fields/);
    expect(fs.readFileSync(report, 'utf8')).not.toContain('secret');
  });
  it('validates the proxied CSRF readiness response', async () => {
    const { verifyCsrfEndpoint } = await import('../../scripts/dev-readiness.cjs');
    const valid = await verifyCsrfEndpoint('http://local.test/api/auth/csrf-token', async () => ({
      ok: true, json: async () => ({ success: true, data: { csrfToken: 'a'.repeat(64) } }),
    }));
    const invalid = await verifyCsrfEndpoint('http://local.test/api/auth/csrf-token', async () => ({
      ok: true, json: async () => ({ success: true, data: { csrfToken: 'short' } }),
    }));
    expect(valid).toBe(true);
    expect(invalid).toBe(false);
  });
  it('persists sanitized backend error type only', async () => {
    const { errorMiddleware } = await import('../src/middleware/errorMiddleware.js');
    const app = express();
    app.use(requestDiagnostics);
    app.get('/api/failure', (_req, _res, next) => next(new Error('cookie=secret; password=private')));
    app.use(errorMiddleware);
    const response = await request(app).get('/api/failure');
    expect(response.status).toBe(500);
    const logText = fs.readFileSync(path.join(tempDir, devLog.LOG_NAME), 'utf8');
    expect(logText).toContain('"event":"backend_error"');
    expect(logText).toContain('"errorType":"Error"');
    expect(logText).not.toContain('secret');
    expect(logText).not.toContain('private');
  });

});
