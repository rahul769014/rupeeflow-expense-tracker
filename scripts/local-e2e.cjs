const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { spawn, spawnSync } = require('node:child_process');
const { once } = require('node:events');
const { randomBytes } = require('node:crypto');
const { pathToFileURL } = require('node:url');

const root = path.resolve(__dirname, '..');
const clientRoot = path.join(root, 'client');
const serverRoot = path.join(root, 'server');
let workRoot;
const localConfigPath = path.join(root, '.env.local-dev.json');
let dataRoot;
let mongod;
let dbProcess;
let backendProcess;
let adminConnection;
let vite;

function isWithin(parent, target) {
  const relative = path.relative(path.resolve(parent), path.resolve(target));
  return relative === '' || (!relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative));
}

function assertTemporaryPath(target) {
  if (!dataRoot || !isWithin(workRoot, dataRoot) || !path.basename(dataRoot).startsWith('rupeeflow-e2e-')) {
    throw new Error('E2E safety guard rejected a non-temporary data path');
  }
  if (target && !isWithin(dataRoot, target)) throw new Error('E2E safety guard rejected a path outside its temporary directory');
}

function findPort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      server.close(error => error ? reject(error) : resolve(port));
    });
  });
}

function spawnProcess(file, args, options) {
  const child = spawn(file, args, { windowsHide: true, stdio: 'inherit', ...options });
  child.once('error', error => console.error(`${path.basename(file)} could not start (${error.code || error.name}).`));
  return child;
}

async function waitForExit(child, timeoutMs = 8000) {
  if (!child || child.exitCode !== null) return true;
  return Promise.race([
    once(child, 'exit').then(() => true),
    new Promise(resolve => setTimeout(() => resolve(false), timeoutMs)),
  ]);
}

async function waitForHttp(url, check) {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    if (backendProcess?.exitCode !== null && backendProcess?.exitCode !== undefined) {
      throw new Error('The isolated E2E backend exited before readiness');
    }
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(700) });
      if (await check(response)) return;
    } catch { /* Poll only the local processes started by this harness. */ }
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  throw new Error(`Isolated local readiness check failed for ${new URL(url).pathname}`);
}

async function stopBackend() {
  if (!backendProcess || backendProcess.exitCode !== null) return;
  backendProcess.kill('SIGTERM');
  if (!await waitForExit(backendProcess)) {
    backendProcess.kill();
    await waitForExit(backendProcess, 3000);
  }
}

async function stopMongo() {
  if (!dbProcess || dbProcess.exitCode !== null) return;
  let shutdownError = null;
  try {
    if (!adminConnection || adminConnection.readyState !== 1) {
      console.error('Disposable MongoDB shutdown command could not run: admin connection was not ready.');
    } else {
      await adminConnection.db.admin().command({ shutdown: 1, force: true });
      console.log('Disposable MongoDB accepted the graceful shutdown command.');
    }
  } catch (error) {
    // Report only sanitized error metadata; never a URI or driver message.
    shutdownError = error;
  }
  if (await waitForExit(dbProcess, 5000)) {
    if (shutdownError?.name === 'MongoNetworkError') {
      console.log('Disposable MongoDB closed its admin connection during shutdown and exited; isolated files can be cleaned up.');
    } else if (shutdownError) {
      console.error(`Disposable MongoDB shutdown ended with ${shutdownError?.name || 'Error'}${shutdownError?.code ? `/${shutdownError.code}` : ''}; owned process exited.`);
    }
    return;
  }
  if (dbProcess.exitCode === null) {
    // This is only the harness-owned mongod, whose data is under the generated test directory.
    const sent = dbProcess.kill();
    console.log(`Disposable MongoDB child termination requested (sent=${sent}).`);
    if (!await waitForExit(dbProcess, 3000)) {
      console.error(`Disposable MongoDB did not exit after owned-child termination request (exitCode=${dbProcess.exitCode}).`);
    }
  }
}

async function startMongo(mongod, mongoPort) {
  const dbPath = path.join(dataRoot, 'mongo-data');
  assertTemporaryPath(dbPath);
  fs.mkdirSync(dbPath, { recursive: false });
  const logPath = path.join(dataRoot, 'mongod.log');
  dbProcess = spawnProcess(mongod, [
    '--dbpath', dbPath, '--port', String(mongoPort), '--replSet', 'rupeeflowE2E',
    '--bind_ip', '127.0.0.1', '--logpath', logPath,
  ], { cwd: root, stdio: 'ignore' });

  const mongoose = require(path.join(serverRoot, 'node_modules/mongoose'));
  const directUri = `mongodb://127.0.0.1:${mongoPort}/admin?directConnection=true`;
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try {
      adminConnection = await mongoose.createConnection(directUri, {
        serverSelectionTimeoutMS: 500, autoIndex: false, autoCreate: false,
      }).asPromise();
      break;
    } catch { await new Promise(resolve => setTimeout(resolve, 250)); }
  }
  if (!adminConnection) throw new Error('Isolated E2E MongoDB did not start');

  await adminConnection.db.admin().command({ replSetInitiate: {
    _id: 'rupeeflowE2E', members: [{ _id: 0, host: `127.0.0.1:${mongoPort}` }],
  } });
  let primary = false;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try { primary = (await adminConnection.db.admin().command({ hello: 1 })).isWritablePrimary; } catch {}
    if (primary) break;
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  if (!primary) throw new Error('Isolated E2E replica did not elect a primary');
}

async function seedIsolatedCategories(mongoUri, emptyEnvPath) {
  process.env.MONGO_URI = mongoUri;
  process.env.DOTENV_CONFIG_PATH = emptyEnvPath;
  const mongoose = require(path.join(serverRoot, 'node_modules/mongoose'));
  await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 5000, autoIndex: false, autoCreate: false });
  if (mongoose.connection.name !== 'rupeeflow_test') {
    await mongoose.disconnect();
    throw new Error('E2E category seed refused a database other than rupeeflow_test');
  }
  try {
    const seedModule = await import(pathToFileURL(path.join(serverRoot, 'src/seeds/seedCategories.js')).href);
    await seedModule.seedDefaultCategories();
  } finally {
    await mongoose.disconnect();
  }
}

async function reopenAdminConnection(mongoPort) {
  const mongoose = require(path.join(serverRoot, 'node_modules/mongoose'));
  const uri = `mongodb://127.0.0.1:${mongoPort}/admin?directConnection=true`;
  adminConnection = await mongoose.createConnection(uri, {
    serverSelectionTimeoutMS: 3000, autoIndex: false, autoCreate: false,
  }).asPromise();
  await adminConnection.db.admin().command({ ping: 1 });
}

async function main() {
  let persistentDbPath = null;
  if (process.platform === 'win32') {
    if (!fs.existsSync(localConfigPath)) throw new Error('Guarded local MongoDB configuration is missing');
    workRoot = path.join(root, 'work');
    if (!fs.existsSync(workRoot)) throw new Error('Ignored project work directory is missing');
    const config = JSON.parse(fs.readFileSync(localConfigPath, 'utf8'));
    if (!path.isAbsolute(config.mongod) || !fs.existsSync(config.mongod)) throw new Error('Configured MongoDB binary unavailable');
    mongod = config.mongod;
    persistentDbPath = path.resolve(config.dbPath);
  } else {
    workRoot = fs.realpathSync(os.tmpdir());
    const configuredMongod = process.env.RUPEEFLOW_TEST_MONGOD;
    if (configuredMongod && (!path.isAbsolute(configuredMongod) || !fs.existsSync(configuredMongod))) {
      throw new Error('RUPEEFLOW_TEST_MONGOD must be an absolute path to an available MongoDB binary');
    }
    mongod = configuredMongod || 'mongod';
    const probe = spawnSync(mongod, ['--version'], { encoding: 'utf8', windowsHide: true, timeout: 5000, stdio: 'ignore' });
    if (probe.error || probe.status !== 0) throw new Error('A working MongoDB executable is required for isolated E2E tests');
  }

  dataRoot = fs.mkdtempSync(path.join(workRoot, 'rupeeflow-e2e-'));
  assertTemporaryPath(dataRoot);
  if (persistentDbPath && (isWithin(persistentDbPath, dataRoot) || isWithin(dataRoot, persistentDbPath))) {
    throw new Error('Refusing an E2E data path that overlaps persistent development storage');
  }
  const emptyEnvPath = path.join(dataRoot, 'empty.env');
  fs.writeFileSync(emptyEnvPath, '');
  const mongoPort = await findPort();
  const backendPort = await findPort();
  const frontendPort = await findPort();
  if ([mongoPort, backendPort, frontendPort].some(port => port < 49152) || new Set([mongoPort, backendPort, frontendPort]).size !== 3) {
    throw new Error('E2E safety guard requires three distinct ephemeral loopback ports');
  }

  await startMongo(mongod, mongoPort);
  const mongoUri = `mongodb://127.0.0.1:${mongoPort}/rupeeflow_test?replicaSet=rupeeflowE2E`;
  await seedIsolatedCategories(mongoUri, emptyEnvPath);
  // The seeder calls mongoose.disconnect(); reconnect the owned admin connection for graceful shutdown.
  await reopenAdminConnection(mongoPort);
  const frontendUrl = `http://127.0.0.1:${frontendPort}`;
  const backendUrl = `http://127.0.0.1:${backendPort}`;
  const logDir = path.join(dataRoot, 'dev-logs');
  fs.mkdirSync(logDir);

  const backendEnv = {
    ...process.env,
    // Development mode enables sanitized request-route diagnostics to trace unexplained E2E 500s.
    // The database remains the separately guarded ephemeral replica and payment/AI dispatch stays disabled.
    NODE_ENV: 'development',
    DOTENV_CONFIG_PATH: emptyEnvPath,
    HOST: '127.0.0.1',
    PORT: String(backendPort),
    MONGO_URI: mongoUri,
    JWT_SECRET: randomBytes(48).toString('hex'),
    CLIENT_URL: frontendUrl,
    RUPEEFLOW_DEV_LOG_DIR: logDir,
    RUPEEFLOW_DEV_RUN_ID: randomBytes(16).toString('hex'),
    RAZORPAY_KEY_ID: '',
    RAZORPAY_KEY_SECRET: '',
    GEMINI_API_KEY: '',
    MONEY_GUIDE_CHAT_INTERNAL_ENABLED: 'false',
    AI_GLOBAL_DAILY_LIMIT: '0',
    AI_GLOBAL_DAILY_LIMIT_VERIFIED: 'false',
    CLOUDINARY_URL: '',
  };
  backendProcess = spawnProcess(process.execPath, ['src/server.js'], { cwd: serverRoot, env: backendEnv });
  await waitForHttp(`${backendUrl}/api/health`, async response => {
    if (!response.ok) return false;
    const body = await response.json();
    return body.data?.database === 'connected';
  });

  process.env.RUPEEFLOW_DEV_LOG_DIR = logDir;
  process.chdir(clientRoot);
  const localVite = await import(pathToFileURL(path.join(clientRoot, 'vite.local.config.js')).href);
  const { createServer } = await import(pathToFileURL(path.join(clientRoot, 'node_modules/vite/dist/node/index.js')).href);
  vite = await createServer({
    ...localVite.default,
    configFile: false,
    root: clientRoot,
    server: {
      ...localVite.default.server,
      host: '127.0.0.1',
      port: frontendPort,
      strictPort: true,
      proxy: localVite.createLocalApiProxy(backendUrl),
    },
  });
  await vite.listen();
  await waitForHttp(frontendUrl, response => Promise.resolve(response.ok));
  await waitForHttp(`${frontendUrl}/api/auth/csrf-token`, async response => {
    if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) return false;
    const body = await response.json();
    return typeof body.data?.csrfToken === 'string' && body.data.csrfToken.length > 0;
  });

  const e2eEnv = {
    ...process.env,
    NODE_ENV: 'test',
    PLAYWRIGHT_BASE_URL: frontendUrl,
    RUPEEFLOW_E2E_ISOLATED: '1',
    RUPEEFLOW_E2E_DB_NAME: 'rupeeflow_test',
    RUPEEFLOW_E2E_MONGO_URI: mongoUri,
  };
  console.log('E2E target: isolated loopback Vite and temporary MongoDB replica. No payment or AI dispatch enabled.');
  const cli = path.join(clientRoot, 'node_modules/@playwright/test/cli.js');
  const result = await new Promise((resolve, reject) => {
    const testProcess = spawnProcess(process.execPath, [cli, 'test', '--config', path.join(clientRoot, 'playwright.config.js')], {
      cwd: clientRoot, env: e2eEnv,
    });
    testProcess.once('error', reject);
    testProcess.once('exit', code => resolve(code ?? 1));
  });
  if (result !== 0) process.exitCode = result;
}

main().catch(error => {
  console.error(`Guarded local E2E failed: ${error.message}`);
  process.exitCode = 1;
}).finally(async () => {
  await vite?.close().catch(() => {});
  await stopBackend();
  await stopMongo();
  await adminConnection?.close().catch(() => {});
  if ((!dbProcess || dbProcess.exitCode !== null) && dataRoot) {
    assertTemporaryPath(dataRoot);
    fs.rmSync(dataRoot, { recursive: true, force: true });
  } else if (dataRoot) {
    console.error('Temporary MongoDB has not exited; its isolated data directory was preserved.');
  }
});
