import 'dotenv/config';
import app from './app.js';
import { connectDB, registerGracefulShutdown } from './config/db.js';
import { validateRequiredEnv } from './config/env.js';

async function startServer() {
  try {
    const { port } = validateRequiredEnv();
    await connectDB();

    const httpServer = app.listen(port, () => {
      console.log(`RupeeFlow server listening on port ${port}`);
      console.log(`Local: http://localhost:${port}`);
      console.log(`Health Check: http://localhost:${port}/api/health`);
    });

    registerGracefulShutdown(httpServer);
  } catch (err) {
    console.error('Failed to start RupeeFlow server:', err.message);
    process.exit(1);
  }
}

startServer();
