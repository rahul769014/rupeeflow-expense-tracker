import { asyncHandler } from '../utils/asyncHandler.js';
import { getSpendingReport, exportSpendingCsv, getSpendingComparison, getSpendingPdfExportData } from '../services/spendingReportService.js';

export const spendingReport = asyncHandler(async (req, res) => {
  const data = await getSpendingReport(req.user.id, req.validated.query);
  res.set('Cache-Control', 'no-store').json({ success: true, data });
});

export const spendingExport = asyncHandler(async (req, res) => {
  const csv = await exportSpendingCsv(req.user.id, req.validated.query);
  res.set({ 'Cache-Control': 'no-store', 'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': 'attachment; filename="rupeeflow-spending.csv"' }).send(csv);
});

export const spendingComparison = asyncHandler(async (req, res) => {
  const data = await getSpendingComparison(req.user.id, req.validated.query);
  res.set('Cache-Control', 'no-store').json({ success: true, data });
});

export const spendingPdfExportData = asyncHandler(async (req, res) => {
  const data = await getSpendingPdfExportData(req.user.id, req.validated.query);
  res.set('Cache-Control', 'no-store').json({ success: true, data });
});
