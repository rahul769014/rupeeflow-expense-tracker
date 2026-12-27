import { spawn } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';

const testDb = new URL(process.env.MONGO_URI || 'mongodb://127.0.0.1:27028/rupeeflow_test?replicaSet=paymentTest');
const isolated = process.env.NODE_ENV === 'test' && testDb.pathname === '/rupeeflow_test';
const serverDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../');
let backend;

async function freePort() {
  const server = net.createServer();
  await new Promise((resolve, reject) => server.listen(0, '127.0.0.1', resolve).once('error', reject));
  const { port } = server.address();
  await new Promise(resolve => server.close(resolve));
  return port;
}

function cookiePairs(response) {
  const entries = typeof response.headers.getSetCookie === 'function'
    ? response.headers.getSetCookie() : [response.headers.get('set-cookie') || ''];
  return entries.map(value => value.split(';', 1)[0]).filter(Boolean).join('; ');
}

function mergeCookies(existing, response) {
  const values = new Map(existing.split('; ').filter(Boolean).map(pair => {
    const separator = pair.indexOf('='); return [pair.slice(0, separator), pair.slice(separator + 1)];
  }));
  for (const pair of cookiePairs(response).split('; ').filter(Boolean)) {
    const separator = pair.indexOf('='); values.set(pair.slice(0, separator), pair.slice(separator + 1));
  }
  return [...values].map(([name, value]) => `${name}=${value}`).join('; ');
}

async function waitForHealth(baseUrl) {
  for (let i = 0; i < 100; i++) {
    if (backend.exitCode !== null) throw new Error('Synthetic backend exited before health readiness');
    try {
      const response = await fetch(`${baseUrl}/api/health`, { signal: AbortSignal.timeout(500) });
      if (response.ok && (await response.json()).data?.database === 'connected') return;
    } catch { /* retry while the isolated test server starts */ }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error('Synthetic backend did not become ready');
}

describe.skipIf(!isolated)('first authentication after a cold backend startup', () => {
  afterAll(async () => {
    if (backend?.exitCode === null) {
      backend.kill('SIGTERM');
      await Promise.race([new Promise(resolve => backend.once('exit', resolve)), new Promise(resolve => setTimeout(resolve, 5000))]);
    }
  });

  it('registers, logs out, accepts the first login and authenticates /me after startup ping', async () => {
    const port = await freePort();
    const baseUrl = `http://127.0.0.1:${port}`;
    backend = spawn(process.execPath, ['src/server.js'], { cwd: serverDir, windowsHide: true, stdio: 'ignore', env: {
      ...process.env, NODE_ENV: 'test', HOST: '127.0.0.1', PORT: String(port),
      MONGO_URI: process.env.MONGO_URI, JWT_SECRET: 'synthetic-cold-start-test-secret-only',
    } });
    await waitForHealth(baseUrl);

    let response = await fetch(`${baseUrl}/api/auth/csrf-token`);
    expect(response.status).toBe(200);
    let cookie = cookiePairs(response);
    let csrfToken = (await response.json()).data.csrfToken;
    const email = `cold-${Date.now()}@example.test`;
    const password = 'SyntheticPass123';
    response = await fetch(`${baseUrl}/api/auth/register`, { method: 'POST', headers: {
      'Content-Type': 'application/json', Cookie: cookie, 'X-CSRF-Token': csrfToken,
    }, body: JSON.stringify({ name: 'Synthetic Cold Start', email, password, confirmPassword: password }) });
    expect(response.status).toBe(201);
    cookie = mergeCookies(cookie, response);
    await response.json();
    expect((await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: cookie } })).status).toBe(401);
    response = await fetch(`${baseUrl}/api/auth/login`, { method: 'POST', headers: {
      'Content-Type': 'application/json', Cookie: cookie, 'X-CSRF-Token': csrfToken,
    }, body: JSON.stringify({ email, password }) });
    expect(response.status).toBe(200);
    cookie = mergeCookies(cookie, response);

    response = await fetch(`${baseUrl}/api/auth/csrf-token`, { headers: { Cookie: cookie } });
    csrfToken = (await response.json()).data.csrfToken;
    cookie = mergeCookies(cookie, response);
    response = await fetch(`${baseUrl}/api/auth/logout`, { method: 'POST', headers: {
      Cookie: cookie, 'X-CSRF-Token': csrfToken,
    } });
    expect(response.status).toBe(200);
    cookie = mergeCookies(cookie, response);

    response = await fetch(`${baseUrl}/api/auth/csrf-token`, { headers: { Cookie: cookie } });
    csrfToken = (await response.json()).data.csrfToken;
    cookie = mergeCookies(cookie, response);
    response = await fetch(`${baseUrl}/api/auth/login`, { method: 'POST', headers: {
      'Content-Type': 'application/json', Cookie: cookie, 'X-CSRF-Token': csrfToken,
    }, body: JSON.stringify({ email, password }) });
    expect(response.status).toBe(200);
    const login = await response.json();
    expect(login.data.user.email).toBe(email);
    cookie = cookiePairs(response);
    response = await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: cookie } });
    expect(response.status).toBe(200);
    expect((await response.json()).data.user.email).toBe(email);
  }, 30000);
});
