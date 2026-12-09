import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { createCorsMiddleware } from './config/cors.js';
import { errorMiddleware, notFoundHandler } from './middleware/errorMiddleware.js';
import apiRouter from './routes/index.js';

const app = express();

// Trust the first reverse-proxy hop (Render/Vercel) for rate limiting and secure cookies
app.set('trust proxy', 1);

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
