import mongoose from 'mongoose';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import Category from '../models/Category.js';
import Transaction from '../models/Transaction.js';
import User from '../models/User.js';
import { DEMO_USER_CREDENTIALS } from '../seeds/seedCategories.js';
import { AppError } from '../utils/AppError.js';
import { assertSafePaise, paiseToRupeeString } from '../utils/money.js';

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Serializes a populated Transaction document into the API DTO.
 * @param {any} tx
 */
export function toTransactionDto(tx) {
  const safePaise = assertSafePaise(tx.amountPaise);
  const category = tx.categoryId;

  return {
    id: String(tx._id),
    type: tx.type,
    title: tx.title ?? '',
    amountPaise: safePaise,
    amount: Number(paiseToRupeeString(safePaise)),
    category: category
      ? {
          id: String(category._id),
          name: category.name,
          slug: category.slug,
          type: category.type,
        }
      : null,
    date: tx.date instanceof Date ? tx.date.toISOString() : new Date(tx.date).toISOString(),
    paymentMethod: tx.paymentMethod ?? null,
    note: tx.note ?? '',
    createdAt: tx.createdAt,
    updatedAt: tx.updatedAt,
  };
}

/**
 * Verifies the category exists, is accessible to the user, and matches transaction type.
 * @param {string} categoryId
 * @param {string} userId
 * @param {'income' | 'expense'} expectedType
 */
async function resolveAccessibleCategory(categoryId, userId, expectedType) {
  const category = await Category.findOne({
    _id: categoryId,
    $or: [{ isDefault: true, userId: null }, { userId }],
  });

  if (!category) {
    throw new AppError('Selected category does not exist', HTTP_STATUS.BAD_REQUEST);
  }

  if (category.type !== expectedType) {
    throw new AppError(
      'Selected category does not match transaction type',
      HTTP_STATUS.BAD_REQUEST
    );
  }

  return category;
}

/**
 * Creates a new transaction strictly owned by userId.
 * @param {string} userId
 * @param {object} payload
 */
export async function createTransaction(userId, payload) {
  assertSafePaise(payload.amountPaise);
  await resolveAccessibleCategory(payload.categoryId, userId, payload.type);

  const docData = {
    userId,
    type: payload.type,
    title: payload.title ?? '',
    amountPaise: payload.amountPaise,
    categoryId: payload.categoryId,
    date: payload.date,
    note: payload.note ?? '',
  };

  if (payload.paymentMethod !== undefined) {
    docData.paymentMethod = payload.paymentMethod;
  }

  const created = await Transaction.create(docData);
  const populated = await Transaction.findOne({ _id: created._id, userId }).populate(
    'categoryId',
    'name slug type'
  );

  return toTransactionDto(populated);
}

/**
 * Lists paginated, filtered, and sorted transactions strictly owned by userId,
 * along with filtered summary totals computed in integer paise.
 * @param {string} userId
 * @param {object} queryParams
 */
export async function listTransactions(userId, queryParams) {
  const userObjectId = new mongoose.Types.ObjectId(userId);
  const matchFilter = { userId: userObjectId };

  if (queryParams.type) {
    matchFilter.type = queryParams.type;
  }
  if (queryParams.categoryId) {
    matchFilter.categoryId = new mongoose.Types.ObjectId(queryParams.categoryId);
  }
  if (queryParams.paymentMethod) {
    matchFilter.paymentMethod = queryParams.paymentMethod;
  }
  if (queryParams.startDate || queryParams.endDate) {
    matchFilter.date = {};
    if (queryParams.startDate) matchFilter.date.$gte = queryParams.startDate;
    if (queryParams.endDate) matchFilter.date.$lte = queryParams.endDate;
  }
  if (queryParams.search) {
    const searchRegex = new RegExp(escapeRegex(queryParams.search), 'i');
    matchFilter.$or = [{ title: searchRegex }, { note: searchRegex }];
  }

  const sortDirection = queryParams.sortOrder === 'asc' ? 1 : -1;
  const sortSpec = {
    [queryParams.sortBy]: sortDirection,
    _id: -1,
  };

  const skip = (queryParams.page - 1) * queryParams.limit;

  const [rows, summaryRows] = await Promise.all([
    Transaction.find(matchFilter)
      .sort(sortSpec)
      .skip(skip)
      .limit(queryParams.limit)
      .populate('categoryId', 'name slug type'),
    Transaction.aggregate([
      { $match: matchFilter },
      {
        $group: {
          _id: null,
          filteredCount: { $sum: 1 },
          totalInflowPaise: {
            $sum: { $cond: [{ $eq: ['$type', 'income'] }, '$amountPaise', 0] },
          },
          totalOutflowPaise: {
            $sum: { $cond: [{ $eq: ['$type', 'expense'] }, '$amountPaise', 0] },
          },
        },
      },
    ]),
  ]);

  const agg = summaryRows[0] || {
    filteredCount: 0,
    totalInflowPaise: 0,
    totalOutflowPaise: 0,
  };

  const totalInflowPaise = assertSafePaise(agg.totalInflowPaise);
  const totalOutflowPaise = assertSafePaise(agg.totalOutflowPaise);
  const netPaise = assertSafePaise(totalInflowPaise - totalOutflowPaise);

  const totalItems = agg.filteredCount;
  const totalPages = totalItems === 0 ? 0 : Math.ceil(totalItems / queryParams.limit);

  return {
    transactions: rows.map(toTransactionDto),
    pagination: {
      page: queryParams.page,
      limit: queryParams.limit,
      totalItems,
      totalPages,
      hasNextPage: totalPages > 0 && queryParams.page < totalPages,
      hasPrevPage: queryParams.page > 1 && totalPages > 0,
    },
    summary: {
      filteredCount: totalItems,
      totalInflowPaise,
      totalInflow: Number(paiseToRupeeString(totalInflowPaise)),
      totalOutflowPaise,
      totalOutflow: Number(paiseToRupeeString(totalOutflowPaise)),
      netPaise,
      net: Number(paiseToRupeeString(netPaise)),
    },
  };
}

/**
 * Retrieves a single owned transaction by ID. Returns 404 if missing or unowned.
 * @param {string} userId
 * @param {string} transactionId
 */
export async function getTransactionById(userId, transactionId) {
  const tx = await Transaction.findOne({ _id: transactionId, userId }).populate(
    'categoryId',
    'name slug type'
  );

  if (!tx) {
    throw new AppError('Transaction not found', HTTP_STATUS.NOT_FOUND);
  }

  return toTransactionDto(tx);
}

/**
 * Updates an owned transaction after validating type/category consistency.
 * @param {string} userId
 * @param {string} transactionId
 * @param {object} updates
 */
export async function updateTransaction(userId, transactionId, updates) {
  const existing = await Transaction.findOne({ _id: transactionId, userId });
  if (!existing) {
    throw new AppError('Transaction not found', HTTP_STATUS.NOT_FOUND);
  }

  const effectiveType = updates.type ?? existing.type;
  const effectiveCategoryId = updates.categoryId ?? String(existing.categoryId);

  if (updates.type !== undefined || updates.categoryId !== undefined) {
    await resolveAccessibleCategory(effectiveCategoryId, userId, effectiveType);
  }

  const setFields = {};
  const unsetFields = {};

  if (updates.type !== undefined) setFields.type = updates.type;
  if (updates.title !== undefined) setFields.title = updates.title;
  if (updates.amountPaise !== undefined) {
    setFields.amountPaise = assertSafePaise(updates.amountPaise);
  }
  if (updates.categoryId !== undefined) setFields.categoryId = updates.categoryId;
  if (updates.date !== undefined) setFields.date = updates.date;
  if (updates.note !== undefined) setFields.note = updates.note;

  if (updates.paymentMethod !== undefined) {
    if (updates.paymentMethod === null || updates.paymentMethod === '') {
      unsetFields.paymentMethod = 1;
    } else {
      setFields.paymentMethod = updates.paymentMethod;
    }
  }

  const updateQuery = {};
  if (Object.keys(setFields).length > 0) updateQuery.$set = setFields;
  if (Object.keys(unsetFields).length > 0) updateQuery.$unset = unsetFields;

  const updated = await Transaction.findOneAndUpdate(
    { _id: transactionId, userId },
    updateQuery,
    { new: true, runValidators: true }
  ).populate('categoryId', 'name slug type');

  if (!updated) {
    throw new AppError('Transaction not found', HTTP_STATUS.NOT_FOUND);
  }

  return toTransactionDto(updated);
}

/**
 * Deletes an owned transaction. Returns 404 if missing or unowned.
 * @param {string} userId
 * @param {string} transactionId
 */
export async function deleteTransaction(userId, transactionId) {
  const deleted = await Transaction.findOneAndDelete({ _id: transactionId, userId });

  if (!deleted) {
    throw new AppError('Transaction not found', HTTP_STATUS.NOT_FOUND);
  }

  return { deletedId: String(deleted._id) };
}

/**
 * Deletes all transactions belonging to the authenticated regular user.
 * Blocks demo@rupeeflow.app from permanently wiping demo transactions.
 * @param {string} userId
 */
export async function deleteAllTransactions(userId) {
  const user = await User.findOne({ _id: userId }).select('email').lean();
  if (!user) {
    throw new AppError('Authentication required', HTTP_STATUS.UNAUTHORIZED);
  }

  if (user.email === DEMO_USER_CREDENTIALS.email) {
    throw new AppError(
      'Demo account transactions cannot be cleared permanently. Log out to reset demo data.',
      HTTP_STATUS.FORBIDDEN
    );
  }

  const result = await Transaction.deleteMany({ userId });
  return { deletedCount: result.deletedCount || 0 };
}
