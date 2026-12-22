import { Router } from 'express';
import { isDatabaseConnected } from '../config/db.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import authRoutes from './authRoutes.js';
import categoryRoutes from './categoryRoutes.js';
import dashboardRoutes from './dashboardRoutes.js';
import moneyGuideRoutes from './moneyGuideRoutes.js';
import reportRoutes from './reportRoutes.js';
import paymentRoutes from './paymentRoutes.js';
import budgetRoutes from './budgetRoutes.js';
import savingsGoalRoutes from './savingsGoalRoutes.js';
import transactionRoutes from './transactionRoutes.js';
import userRoutes from './userRoutes.js';

const router = Router();

/**
 * Health check endpoint reporting server and MongoDB connectivity status.
 */
router.get('/health', (_req, res) => {
  if (!isDatabaseConnected()) {
    return res.status(HTTP_STATUS.SERVICE_UNAVAILABLE).json({
      success: false,
      message: 'Service temporarily unavailable',
    });
  }

  return res.status(HTTP_STATUS.OK).json({
    success: true,
    data: {
      status: 'ok',
      database: 'connected',
      timestamp: new Date().toISOString(),
    },
  });
});

router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/categories', categoryRoutes);
router.use('/transactions', transactionRoutes);
router.use('/dashboard', dashboardRoutes);
router.use('/reports', reportRoutes);
router.use('/money-guide', moneyGuideRoutes);
router.use('/payments', paymentRoutes);
router.use('/budgets', budgetRoutes);
router.use('/savings-goals', savingsGoalRoutes);

export default router;
