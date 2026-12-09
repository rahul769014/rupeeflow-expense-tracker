import { HTTP_STATUS } from '../constants/httpStatus.js';
import {
  createTransaction,
  deleteAllTransactions,
  deleteTransaction,
  getTransactionById,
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
  const data = await deleteTransaction(req.user.id, req.validated.params.id);

  return res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Transaction deleted successfully',
    data,
  });
});

export const removeAllTransactions = asyncHandler(async (req, res) => {
  const data = await deleteAllTransactions(req.user.id);

  return res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'All transactions cleared successfully',
    data,
  });
});
