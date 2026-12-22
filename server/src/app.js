import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { createCorsMiddleware } from './config/cors.js';
import { getEnv } from './config/env.js';
import { errorMiddleware, notFoundHandler } from './middleware/errorMiddleware.js';
import { requestDiagnostics } from './middleware/requestDiagnostics.js';
import apiRouter from './routes/index.js';

const app = express();

// The deployment must explicitly name its trusted proxy topology through TRUST_PROXY.
app.set('trust proxy', getEnv().trustProxy);

app.use(requestDiagnostics);

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", 'https://checkout.razorpay.com'],
        frameSrc: ["'self'", 'https://api.razorpay.com', 'https://checkout.razorpay.com'],
        connectSrc: ["'self'", 'https://api.razorpay.com', 'https://lumberjack.razorpay.com'],
        imgSrc: ["'self'", 'data:', 'https://checkout.razorpay.com'],
      },
    },
  })
);
app.use(createCorsMiddleware());
app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());

app.use('/api', apiRouter);

app.use('/api', notFoundHandler);
app.use(errorMiddleware);

export default app;
