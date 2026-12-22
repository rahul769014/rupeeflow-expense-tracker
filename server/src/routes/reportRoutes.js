import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { requireAuth } from '../middleware/authMiddleware.js';
import { requireActivePro } from '../middleware/requireActivePro.js';
import { validateRequest } from '../middleware/validateMiddleware.js';
import { spendingReport, spendingExport, spendingComparison, spendingPdfExportData } from '../controllers/reportController.js';
import { spendingReportQuery, spendingComparisonQuery, spendingPdfExportQuery } from '../validators/reportValidator.js';

const router = Router();
const exportLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, max: 10, standardHeaders: true, legacyHeaders: false,
  keyGenerator: req => req.user.id,
  handler: (_req, res) => res.status(429).json({ success: false, message: 'Export limit reached. Please try again later.' }),
});
const pdfDataLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, max: 10, standardHeaders: true, legacyHeaders: false,
  keyGenerator: req => req.user.id,
  handler: (_req, res) => res.status(429).json({ success: false, message: 'PDF report limit reached. Please try again later.' }),
});
router.use(requireAuth);
router.get('/spending', validateRequest({ query: spendingReportQuery }), spendingReport);
router.get('/spending/compare', requireActivePro, validateRequest({ query: spendingComparisonQuery }), spendingComparison);
router.get('/spending/pdf-data', pdfDataLimiter, requireActivePro, validateRequest({ query: spendingPdfExportQuery }), spendingPdfExportData);
router.get('/spending/export', exportLimiter, validateRequest({ query: spendingReportQuery }), spendingExport);
export default router;

