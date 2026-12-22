import { HTTP_STATUS } from '../constants/httpStatus.js';
import {
  createTransaction,
  deleteAllTransactions,
  deleteTransaction,
  getTransactionById,
  getCorrectionHistory,
  listDeletedTransactions,
  restoreTransaction,
  listTransactions,
  updateTransaction,
} from '../services/transactionService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getTransactions = asyncHandler(async (req, res) => {
  const data = await listTransactions(req.user.id, req.validated.query);

  return res.status(HTTP_STATUS.OK).json({
    success: true,
    data,
  });
});

export const getTransaction = asyncHandler(async (req, res) => {
  const transaction = await getTransactionById(req.user.id, req.validated.params.id);

  return res.status(HTTP_STATUS.OK).json({
    success: true,
    data: { transaction },
  });
});

export const postTransaction = asyncHandler(async (req, res) => {
  const transaction = await createTransaction(req.user.id, req.validated.body);

  return res.status(HTTP_STATUS.CREATED).json({
    success: true,
    message: 'Transaction saved successfully',
    data: { transaction },
  });
});

export const patchTransaction = asyncHandler(async (req, res) => {
  const transaction = await updateTransaction(
    req.user.id,
    req.validated.params.id,
    req.validated.body
  );

  return res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Transaction updated successfully',
    data: { transaction },
  });
});

export const removeTransaction = asyncHandler(async (req, res) => {
  const data = await deleteTransaction(req.user.id, req.validated.params.id, req.validated.query.revision);

  return res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Transaction deleted successfully',
    data,
  });
});

export const getDeletedTransactions = asyncHandler(async (req, res) => {
  const { page, limit } = req.validated.query;
  return res.json({ success: true, data: await listDeletedTransactions(req.user.id, page, limit) });
});

export const postRestoreTransaction = asyncHandler(async (req, res) => {
  const transaction = await restoreTransaction(req.user.id, req.validated.params.id, req.validated.body.revision);
  return res.json({ success: true, data: { transaction } });
});

export const getTransactionHistory = asyncHandler(async (req, res) => {
  const history = await getCorrectionHistory(req.user.id, req.validated.params.id);
  return res.json({ success: true, data: { history } });
});

export const removeAllTransactions = asyncHandler(async (req, res) => {
  const data = await deleteAllTransactions(req.user.id);

  return res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'All transactions cleared successfully',
    data,
  });
});
