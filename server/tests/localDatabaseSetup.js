// Runs before test modules can load dotenv or open a database connection.
import mongoose from 'mongoose';
import fs from 'node:fs';
import path from 'node:path';

const uri = 'mongodb://127.0.0.1:27028/rupeeflow_test?replicaSet=paymentTest';
const expectedPath = process.env.PAYMENT_TEST_DB_PATH;
if (!expectedPath || !path.isAbsolute(expectedPath)) {
  throw new Error('Run backend tests with npm run test:server:local to require a temporary isolated replica');
}
for (const key of ['MONGO_URI', 'PAYMENT_TEST_MONGO_URI']) {
  if (process.env[key] && process.env[key] !== uri) {
    throw new Error('Refusing non-test MongoDB configuration in ' + key);
  }
  process.env[key] = uri;
}
const client = await mongoose.createConnection(uri + '&directConnection=true', {
  autoIndex: false, autoCreate: false, serverSelectionTimeoutMS: 4000,
}).asPromise();
try {
  const [hello, options] = await Promise.all([
    client.db.admin().command({hello: 1}),
    client.db.admin().command({getCmdLineOpts: 1}),
  ]);
  if (process.env.NODE_ENV !== 'test' || hello.setName !== 'paymentTest' ||
      hello.hosts?.join() !== '127.0.0.1:27028' || !hello.isWritablePrimary ||
      fs.realpathSync(options.parsed.storage.dbPath) !== fs.realpathSync(expectedPath)) {
    throw new Error('Isolated test replica required');
  }
} finally {
  await client.close();
}
