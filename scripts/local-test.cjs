const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');
const { once } = require('node:events');
const net = require('node:net');

const root = path.resolve(__dirname, '..');
const work = path.join(root, 'work');
let mongod;
let temporaryRoot;
if (process.platform === 'win32') {
  const config = JSON.parse(fs.readFileSync(path.join(root, '.env.local-dev.json'), 'utf8'));
  if (!path.isAbsolute(config.mongod) || !fs.existsSync(config.mongod)) {
    throw new Error('Configured MongoDB binary unavailable');
  }
  mongod = config.mongod;
  fs.mkdirSync(work, { recursive: true });
  temporaryRoot = fs.realpathSync(work);
} else {
  const configuredMongod = process.env.RUPEEFLOW_TEST_MONGOD;
  if (configuredMongod && (!path.isAbsolute(configuredMongod) || !fs.existsSync(configuredMongod))) {
    throw new Error('RUPEEFLOW_TEST_MONGOD must be an absolute path to an available MongoDB binary');
  }
  mongod = configuredMongod || 'mongod';
  const probe = spawnSync(mongod, ['--version'], { encoding: 'utf8', windowsHide: true, timeout: 5000, stdio: 'ignore' });
  if (probe.error || probe.status !== 0) throw new Error('A working MongoDB executable is required for the isolated backend test replica');
  temporaryRoot = fs.realpathSync(os.tmpdir());
}
const data = fs.mkdtempSync(path.join(temporaryRoot, 'rupeeflow-test-'));
const log = path.join(data, 'mongod.log');
const port = 27028;
let child;
let connection;
let stopping = false;

function assertInTemporaryRoot(target) {
  const resolved = path.resolve(target);
  const relative = path.relative(temporaryRoot, resolved);
  if (!relative.startsWith(`rupeeflow-test-${path.sep}`) && !relative.startsWith('rupeeflow-test-'))
    throw new Error('Refusing to operate outside the generated test directory');
}
function isListening() {
  return new Promise(resolve => {
    const socket = net.connect(port, '127.0.0.1');
    socket.once('connect', () => { socket.destroy(); resolve(true); });
    socket.once('error', () => resolve(false));
  });
}
function run(file, args, options = {}) {
  return new Promise((resolve, reject) => {
    const process = spawn(file, args, { cwd: path.join(root, 'server'), stdio: 'inherit', ...options });
    process.once('error', reject);
    process.once('exit', code => code === 0 ? resolve() : reject(new Error(`${path.basename(file)} exited with ${code}`)));
  });
}
async function shutdownMongo() {
  if (!child || child.exitCode !== null) return;
  try {
    await connection?.db.admin().command({ shutdown: 1, force: true });
  } catch {}
  if (child.exitCode === null) {
    const exited = await Promise.race([once(child, 'exit').then(() => true), new Promise(resolve => setTimeout(() => resolve(false), 5000))]);
    if (!exited && child.exitCode === null) {
      child.kill();
      await once(child, 'exit').catch(() => {});
    }
  }
}
async function main() {
  assertInTemporaryRoot(data);
  if (await isListening()) throw new Error('Test port 27028 is already occupied; refusing to use an unknown database');

  child = spawn(mongod, ['--dbpath', data, '--port', String(port), '--replSet', 'paymentTest',
    '--bind_ip', '127.0.0.1', '--logpath', log], { windowsHide: true, stdio: 'ignore' });
  const mongoose = require('../server/node_modules/mongoose');
  const uri = 'mongodb://127.0.0.1:27028/rupeeflow_test?replicaSet=paymentTest';
  const bootstrapUri = 'mongodb://127.0.0.1:27028/admin?directConnection=true';
  for (let attempt = 0; attempt < 40; attempt++) {
    try {
      connection = await mongoose.createConnection(bootstrapUri, {
        serverSelectionTimeoutMS: 500, autoIndex: false, autoCreate: false,
      }).asPromise();
      break;
    } catch { await new Promise(resolve => setTimeout(resolve, 250)); }
  }
  if (!connection) throw new Error('Isolated temporary MongoDB did not start');

  await connection.db.admin().command({ replSetInitiate: {
    _id: 'paymentTest', members: [{ _id: 0, host: '127.0.0.1:27028' }],
  } });
  let primary = false;
  for (let attempt = 0; attempt < 40; attempt++) {
    try { primary = (await connection.db.admin().command({ hello: 1 })).isWritablePrimary; } catch {}
    if (primary) break;
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  if (!primary) throw new Error('Isolated test replica did not elect a primary');
  await connection.close();
  connection = await mongoose.createConnection(uri, {
    serverSelectionTimeoutMS: 3000, autoIndex: false, autoCreate: false,
  }).asPromise();

  const testEnv = { ...process.env, NODE_ENV: 'test', MONGO_URI: uri,
    PAYMENT_TEST_MONGO_URI: uri, PAYMENT_TEST_DB_PATH: data,
    // The isolated suite has no .env on clean CI runners. Use a fixed synthetic
    // secret so registration/login tests exercise signing without reading a
    // developer or hosted credential from the parent environment.
    JWT_SECRET: 'rupeeflow-isolated-test-secret-only-32-bytes-minimum' };
  await run(process.execPath, [path.join(root, 'server/node_modules/vitest/vitest.mjs'), 'run', '--configLoader', 'native', ...process.argv.slice(2)], { env: testEnv });
  console.log('Backend suite used temporary paymentTest replica only.');
}

process.once('SIGINT', () => { stopping = true; });
process.once('SIGTERM', () => { stopping = true; });
main().catch(error => { console.error(error.message); process.exitCode = 1; })
  .finally(async () => {
    await shutdownMongo();
    await connection?.close().catch(() => {});
    if (!child || child.exitCode !== null) {
      assertInTemporaryRoot(data);
      fs.rmSync(data, { recursive: true, force: true });
    }
  });

