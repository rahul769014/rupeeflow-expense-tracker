import 'dotenv/config';
import devLog from '../../scripts/local-dev-log.cjs';
import app from './app.js';
import { connectDB, registerGracefulShutdown } from './config/db.js';
import { validateRequiredEnv } from './config/env.js';
import { cleanProfilePhotos } from './services/profilePhotoService.js';
import { cleanExpiredTransactions } from './services/transactionService.js';
import SavingsGoal from './models/SavingsGoal.js';
import SavingsGoalContribution from './models/SavingsGoalContribution.js';

async function startServer() {
  const runId = process.env.RUPEEFLOW_DEV_RUN_ID;
  devLog.recordBackendStartup(runId);
  process.once('exit', code=>devLog.writeEvent('backend_process_exit', {runId, exitCode:code}));
  try {
    const { port } = validateRequiredEnv();
    await connectDB();
    // Unique slot and idempotency indexes enforce goal/contribution caps and retries.
    await Promise.all([SavingsGoal.init(), SavingsGoalContribution.init()]);
    devLog.writeEvent('backend_database_connected', {runId});

    const onListening = () => {
      console.log('RupeeFlow server listening on port ' + port);
      console.log('Local: http://localhost:' + port);
      console.log('Health Check: http://localhost:' + port + '/api/health');
      devLog.writeEvent('backend_listening', {runId, port});
    };
    const httpServer = process.env.HOST
      ? app.listen(port, process.env.HOST, onListening)
      : app.listen(port, onListening);

    const cleanup = () => cleanProfilePhotos().catch(() => {});
    cleanup();
    const cleanupTimer = setInterval(cleanup, 60 * 1000);
    const cleanTransactions = () => cleanExpiredTransactions().catch(() => {});
    cleanTransactions();
    const transactionCleanupTimer = setInterval(cleanTransactions, 60 * 1000);
    transactionCleanupTimer.unref();
    cleanupTimer.unref();
    httpServer.on('close', () => {
      clearInterval(cleanupTimer);
      clearInterval(transactionCleanupTimer);
    });

    registerGracefulShutdown(httpServer);
  } catch (err) {
    devLog.writeEvent('backend_startup_failure', {runId, errorType:devLog.safeErrorType(err)});
    console.error('Failed to start RupeeFlow server (error type):', devLog.safeErrorType(err));
    process.exit(1);
  }
}

startServer();
