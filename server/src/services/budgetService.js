import mongoose from 'mongoose';
import Budget from '../models/Budget.js';
import Category from '../models/Category.js';
import Transaction from '../models/Transaction.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { AppError } from '../utils/AppError.js';
import { assertSafePaise, paiseToRupeeString } from '../utils/money.js';

const utcMonthStart = (year, month) => new Date(Date.UTC(year, month - 1, 1));

function assertNotFuturePeriod(year, month, now = new Date()) {
  const start = utcMonthStart(year, month);
  const current = utcMonthStart(now.getUTCFullYear(), now.getUTCMonth() + 1);
  if (start > current) throw new AppError('Future budget periods are unavailable', HTTP_STATUS.BAD_REQUEST);
  return start;
}

function warningFor(spentPaise, limitPaise) {
  const spent = BigInt(spentPaise);
  const limit = BigInt(limitPaise);
  if (spent > limit) return 'over_budget';
  if (spent === limit) return 'limit_reached';
  if (spent * 100n >= limit * 80n) return 'approaching_limit';
  return 'on_track';
}

function budgetDto(budget, category, spentPaise) {
  const limitPaise = assertSafePaise(budget.limitPaise);
  spentPaise = assertSafePaise(spentPaise);
  const remainingPaise = assertSafePaise(limitPaise - spentPaise);
  const overBudgetPaise = Math.max(0, -remainingPaise);
  return {
    id: String(budget._id),
    category: category ? { id: String(category._id), name: category.name, slug: category.slug } : null,
    year: budget.periodStart.getUTCFullYear(),
    month: budget.periodStart.getUTCMonth() + 1,
    periodStart: budget.periodStart.toISOString(),
    limitPaise,
    limitAmount: Number(paiseToRupeeString(limitPaise)),
    spentPaise,
    spentAmount: Number(paiseToRupeeString(spentPaise)),
    remainingPaise,
    overBudgetPaise,
    percentage: Number(((spentPaise / limitPaise) * 100).toFixed(2)),
    warning: warningFor(spentPaise, limitPaise),
    createdAt: budget.createdAt,
    updatedAt: budget.updatedAt,
  };
}

async function resolveExpenseCategory(categoryId, userId) {
  const category = await Category.findOne({ _id: categoryId,
    $or: [{ isDefault: true, userId: null }, { userId }] }).select('name slug type').lean();
  if (!category || category.type !== 'expense') {
    throw new AppError('Select an available expense category', HTTP_STATUS.BAD_REQUEST);
  }
  return category;
}

function validateDuplicate(error) {
  if (error?.code === 11000) throw new AppError('A budget already exists for this category and month', HTTP_STATUS.CONFLICT);
  throw error;
}

export async function listBudgets(userId, { year, month }, now = new Date()) {
  const periodStart = assertNotFuturePeriod(year, month, now);
  const owner = new mongoose.Types.ObjectId(userId);
  const budgets = await Budget.find({ userId: owner, periodStart }).sort({ categoryId: 1 }).lean();
  if (!budgets.length) return { period: { year, month, periodStart: periodStart.toISOString(), timezone: 'UTC' }, budgets: [] };

  const categoryIds = budgets.map(budget => budget.categoryId);
  const nextMonth = new Date(Date.UTC(year, month, 1));
  const [spentRows, categories] = await Promise.all([
    Transaction.aggregate([
      { $match: { userId: owner, categoryId: { $in: categoryIds }, type: 'expense', deletedAt: null,
        date: { $gte: periodStart, $lt: nextMonth, $lte: now } } },
      { $group: { _id: '$categoryId', spentPaise: { $sum: '$amountPaise' } } },
    ]).option({ maxTimeMS: 10000 }),
    Category.find({ _id: { $in: categoryIds }, $or: [{ isDefault: true, userId: null }, { userId: owner }] })
      .select('name slug').lean(),
  ]);
  const spentByCategory = new Map(spentRows.map(row => [String(row._id), assertSafePaise(row.spentPaise)]));
  const categoryById = new Map(categories.map(category => [String(category._id), category]));
  return {
    period: { year, month, periodStart: periodStart.toISOString(), timezone: 'UTC' },
    budgets: budgets.map(budget => budgetDto(budget, categoryById.get(String(budget.categoryId)),
      spentByCategory.get(String(budget.categoryId)) || 0)),
  };
}

export async function createBudget(userId, { categoryId, year, month, limitPaise }, now = new Date()) {
  const periodStart = assertNotFuturePeriod(year, month, now);
  assertSafePaise(limitPaise);
  await resolveExpenseCategory(categoryId, userId);
  try {
    const created = await Budget.create({ userId, categoryId, periodStart, limitPaise });
    const { budgets } = await listBudgets(userId, { year, month }, now);
    return budgets.find(budget => budget.id === String(created._id));
  } catch (error) {
    validateDuplicate(error);
  }
}

export async function updateBudget(userId, id, { limitPaise }) {
  assertSafePaise(limitPaise);
  const updated = await Budget.findOneAndUpdate({ _id: id, userId }, { $set: { limitPaise } },
    { returnDocument: 'after', runValidators: true });
  if (!updated) throw new AppError('Budget not found', HTTP_STATUS.NOT_FOUND);
  const category = await resolveExpenseCategory(updated.categoryId, userId).catch(() => null);
  const { budgets } = await listBudgets(userId,
    { year: updated.periodStart.getUTCFullYear(), month: updated.periodStart.getUTCMonth() + 1 });
  return budgets.find(budget => budget.id === String(updated._id)) || budgetDto(updated, category, 0);
}

export async function deleteBudget(userId, id) {
  const removed = await Budget.findOneAndDelete({ _id: id, userId });
  if (!removed) throw new AppError('Budget not found', HTTP_STATUS.NOT_FOUND);
  return { id: String(removed._id), deleted: true };
}
