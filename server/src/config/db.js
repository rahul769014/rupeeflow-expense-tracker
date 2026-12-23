import mongoose from 'mongoose';
import devLog from '../../../scripts/local-dev-log.cjs';

let listenersRegistered = false;

/**
 * Checks whether Mongoose currently has an active MongoDB connection.
 * @returns {boolean}
 */
export function isDatabaseConnected() {
  return mongoose.connection.readyState === 1;
}

/**
 * Establishes the Mongoose connection to MongoDB using MONGO_URI.
 * @returns {Promise<typeof mongoose>}
 */
export async function connectDB() {
  const mongoUri = process.env.MONGO_URI?.trim();

  if (!mongoUri) {
    throw new Error('MONGO_URI is not configured in server/.env');
  }

  mongoose.set('strictQuery', true);

  if (!listenersRegistered) {
    mongoose.connection.on('error', (err) => {
      devLog.writeEvent('backend_error', {runId:process.env.RUPEEFLOW_DEV_RUN_ID, errorType:devLog.safeErrorType(err)});
      console.error('MongoDB connection error type:', devLog.safeErrorType(err));
    });

    mongoose.connection.on('disconnected', () => {
      devLog.writeEvent('backend_database_disconnected', {runId:process.env.RUPEEFLOW_DEV_RUN_ID});
      console.warn('MongoDB disconnected');
    });

    listenersRegistered = true;
  }

  const conn = await mongoose.connect(mongoUri, {
    maxPoolSize: 10,
    serverSelectionTimeoutMS: 10000,
  });

  // `readyState === 1` confirms Mongoose has a connected topology, but does not
  // prove an application operation can complete. Verify the database command
  // path before the HTTP server begins accepting login and session requests.
  await conn.connection.db.admin().command({ ping: 1 });

  console.log(`MongoDB connected: ${conn.connection.host}/${conn.connection.name}`);
  return conn;
}

/**
 * Closes the active Mongoose connection cleanly.
 * @returns {Promise<void>}
 */
export async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.close();
  }
}

/**
 * Registers SIGINT and SIGTERM handlers for graceful server and DB shutdown.
 * @param {import('http').Server} httpServer
 */
export function registerGracefulShutdown(httpServer) {
  let shuttingDown = false;

  const shutdown = async (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`${signal} received. Closing HTTP server and MongoDB connection...`);

    try {
      await new Promise((resolve, reject) => {
        httpServer.close((err) => (err ? reject(err) : resolve()));
      });
      await disconnectDB();
      console.log('Graceful shutdown complete.');
      process.exit(0);
    } catch (err) {
      devLog.writeEvent('backend_error', {runId:process.env.RUPEEFLOW_DEV_RUN_ID, errorType:devLog.safeErrorType(err)});
      console.error('Error during graceful shutdown type:', devLog.safeErrorType(err));
      process.exit(1);
    }
  };

  process.once('SIGINT', () => shutdown('SIGINT'));
  process.once('SIGTERM', () => shutdown('SIGTERM'));
}
