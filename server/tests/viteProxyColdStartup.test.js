import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import net from 'node:net';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';

const testDb = new URL(process.env.MONGO_URI || 'mongodb://127.0.0.1:27028/rupeeflow_test?replicaSet=paymentTest');
const isolated = process.env.NODE_ENV === 'test' && testDb.pathname === '/rupeeflow_test';
const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const serverDir = path.join(projectRoot, 'server');
const clientDir = path.join(projectRoot, 'client');
let backend;
let vite;
let originalNodeEnv;

async function freePort() {
  const server = net.createServer();
  await new Promise((resolve, reject) => server.listen(0, '127.0.0.1', resolve).once('error', reject));
  const port = server.address().port;
  await new Promise(resolve => server.close(resolve));
  return port;
}

function cookiePairs(response) {
  const entries = typeof response.headers.getSetCookie === 'function'
    ? response.headers.getSetCookie() : [response.headers.get('set-cookie') || ''];
  return entries.map(value => value.split(';', 1)[0]).filter(Boolean).join('; ');
}

function mergeCookies(existing, response) {
  const pairs = new Map(existing.split('; ').filter(Boolean).map(pair => {
    const i = pair.indexOf('='); return [pair.slice(0, i), pair.slice(i + 1)];
  }));
  for (const pair of cookiePairs(response).split('; ').filter(Boolean)) {
    const i = pair.indexOf('='); pairs.set(pair.slice(0, i), pair.slice(i + 1));
  }
  return [...pairs].map(([name, value]) => `${name}=${value}`).join('; ');
}

async function waitForHealth(baseUrl) {
  for (let i = 0; i < 300; i++) {
    if (backend.exitCode !== null) throw new Error('Synthetic backend exited before health readiness');
    try {
      const response = await fetch(`${baseUrl}/api/health`, { signal: AbortSignal.timeout(500) });
      if (response.ok && (await response.json()).data?.database === 'connected') return;
    } catch { /* wait only for the cold test backend to bind */ }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error('Synthetic backend did not become ready');
}

async function stopBackend() {
  if (!backend || backend.exitCode !== null) return;
  backend.kill('SIGTERM');
  await Promise.race([new Promise(resolve => backend.once('exit', resolve)), new Promise(resolve => setTimeout(resolve, 5000))]);
  if (backend.exitCode === null && backend.signalCode === null) throw new Error('Synthetic backend did not stop gracefully');
}

async function startBackend(port) {
  const runId = randomBytes(16).toString('hex');
  backend = spawn(process.execPath, ['src/server.js'], { cwd: serverDir, windowsHide: true, stdio: 'ignore', env: {
    ...process.env, NODE_ENV: 'development', HOST: '127.0.0.1', PORT: String(port),
    MONGO_URI: process.env.MONGO_URI, JWT_SECRET: 'synthetic-vite-proxy-test-secret-only',
    RUPEEFLOW_DEV_RUN_ID: runId,
  } });
  await waitForHealth(`http://127.0.0.1:${port}`);
  return runId;
}

async function verifyStableRun(baseUrl, backendPort, runId, durationMs = 15000) {
  const until = Date.now() + durationMs;
  while (Date.now() < until) {
    if (backend.exitCode !== null) throw new Error('Stable backend exited during observation window');
    const [backendHealth, proxyHealth] = await Promise.all([
      fetch(`http://127.0.0.1:${backendPort}/api/health`, { signal: AbortSignal.timeout(1000) }),
      fetch(`${baseUrl}/api/health`, { signal: AbortSignal.timeout(1000) }),
    ]);
    expect(backendHealth.status).toBe(200);
    expect(proxyHealth.status).toBe(200);
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  const fs = await import('node:fs/promises');
  const lines = (await fs.readFile(path.join(projectRoot, 'work/dev-logs/rupeeflow-dev.jsonl'), 'utf8')).trim().split(/\r?\n/);
  const matching = lines.map(line => { try { return JSON.parse(line); } catch { return null; } })
    .filter(row => row?.runId === runId);
  expect(matching.filter(row => row.event === 'backend_start')).toHaveLength(1);
  expect(matching.some(row => row.event === 'backend_restart')).toBe(false);
}

describe.skipIf(!isolated)('Vite proxy cold-start login behavior', () => {
  afterAll(async () => {
    await vite?.close();
    await stopBackend();
    if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalNodeEnv;
  });

  it('records a refused upstream safely and succeeds on first login through Vite after two cold starts', async () => {
    originalNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'development';
    const backendPort = await freePort();
    const viteModule = await import(pathToFileURL(path.join(clientDir, 'node_modules/vite/dist/node/index.js')).href);
    const configModule = await import(pathToFileURL(path.join(clientDir, 'vite.local.config.js')).href);
    const openVite = async () => {
      vite = await viteModule.createServer({ configFile: false, logLevel: 'silent', server: {
        host: '127.0.0.1', port: 0, strictPort: false,
        proxy: configModule.createLocalApiProxy(`http://127.0.0.1:${backendPort}`),
      } });
      await vite.listen();
      return `http://127.0.0.1:${vite.httpServer.address().port}`;
    };
    let baseUrl = await openVite();

    const refused = await fetch(`${baseUrl}/api/auth/login`, { method: 'POST', headers: {
      'Content-Type': 'application/json',
    }, body: JSON.stringify({ email: 'synthetic@example.test', password: 'SyntheticOnly123' }) });
    expect(refused.status).toBe(503);
    expect(refused.headers.get('content-type')).toContain('application/json');
    const refusedBody = await refused.text();
    expect(refusedBody.length).toBeGreaterThan(0);
    const proxyFailure = JSON.parse(refusedBody);
    expect(refused.headers.get('x-request-id')).toBe(proxyFailure.requestId);
    expect(proxyFailure.message).toMatch(/Backend temporarily unavailable/);

    const logPath = path.join(projectRoot, 'work/dev-logs/rupeeflow-dev.jsonl');
    const rows = (await import('node:fs/promises')).readFile(logPath, 'utf8').then(text => text.trim().split(/\r?\n/));
    const logEntries = await rows;
    const failureRow = logEntries.map(line => { try { return JSON.parse(line); } catch { return null; } })
      .find(row => row?.event === 'vite_proxy_error' && row.requestId === proxyFailure.requestId);
    expect(failureRow).toMatchObject({ method: 'POST', route: '/api/auth/login', status: 503,
      errorCode: 'ECONNREFUSED', process: 'frontend_proxy' });
    expect(JSON.stringify(failureRow)).not.toContain('SyntheticOnly123');

    let backendRunId = await startBackend(backendPort);
    const csrf = async cookie => fetch(`${baseUrl}/api/auth/csrf-token`, { headers: cookie ? { Cookie: cookie } : {} });
    let response = await csrf();
    let cookie = cookiePairs(response);
    let csrfToken = (await response.json()).data.csrfToken;
    const email = `vite-cold-${Date.now()}@example.test`;
    const password = 'SyntheticAccount123';
    response = await fetch(`${baseUrl}/api/auth/register`, { method: 'POST', headers: {
      'Content-Type': 'application/json', Cookie: cookie, 'X-CSRF-Token': csrfToken,
    }, body: JSON.stringify({ name: 'Vite Proxy Test', email, password, confirmPassword: password }) });
    expect(response.status).toBe(201);
    cookie = mergeCookies(cookie, response);
    await response.json();
    expect((await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: cookie } })).status).toBe(401);
    response = await fetch(`${baseUrl}/api/auth/login`, { method: 'POST', headers: {
      'Content-Type': 'application/json', Cookie: cookie, 'X-CSRF-Token': csrfToken,
    }, body: JSON.stringify({ email, password }) });
    expect(response.status).toBe(200);
    cookie = mergeCookies(cookie, response);

    response = await csrf(cookie);
    csrfToken = (await response.json()).data.csrfToken;
    cookie = mergeCookies(cookie, response);
    response = await fetch(`${baseUrl}/api/auth/logout`, { method: 'POST', headers: { Cookie: cookie, 'X-CSRF-Token': csrfToken } });
    expect(response.status).toBe(200);
    cookie = mergeCookies(cookie, response);
    response = await csrf(cookie);
    csrfToken = (await response.json()).data.csrfToken;
    cookie = mergeCookies(cookie, response);
    response = await fetch(`${baseUrl}/api/auth/login`, { method: 'POST', headers: {
      'Content-Type': 'application/json', Cookie: cookie, 'X-CSRF-Token': csrfToken,
    }, body: JSON.stringify({ email, password }) });
    expect(response.status).toBe(200);
    cookie = cookiePairs(response);
    expect((await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: cookie } })).status).toBe(200);
    await verifyStableRun(baseUrl, backendPort, backendRunId);

    await csrf(cookie).then(async tokenResponse => {
      const token = (await tokenResponse.json()).data.csrfToken;
      cookie = mergeCookies(cookie, tokenResponse);
      await fetch(`${baseUrl}/api/auth/logout`, { method: 'POST', headers: { Cookie: cookie, 'X-CSRF-Token': token } });
    });
    await vite.close(); vite = null;
    await stopBackend();

    backendRunId = await startBackend(backendPort);
    baseUrl = await openVite();
    response = await csrf(cookie);
    csrfToken = (await response.json()).data.csrfToken;
    cookie = mergeCookies(cookie, response);
    response = await fetch(`${baseUrl}/api/auth/login`, { method: 'POST', headers: {
      'Content-Type': 'application/json', Cookie: cookie, 'X-CSRF-Token': csrfToken,
    }, body: JSON.stringify({ email, password }) });
    expect(response.status).toBe(200);
    cookie = cookiePairs(response);
    expect((await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: cookie } })).status).toBe(200);
    await verifyStableRun(baseUrl, backendPort, backendRunId);
    await vite.close(); vite = null;
    await stopBackend();
  }, 150000);
});
