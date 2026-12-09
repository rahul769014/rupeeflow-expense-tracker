import mongoose from 'mongoose';
import Category from '../models/Category.js';
import Transaction from '../models/Transaction.js';
import { assertSafePaise, paiseToRupeeString } from '../utils/money.js';
import { toTransactionDto } from './transactionService.js';

const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatYearMonth(date) {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

function resolveTargetMonth(monthParam) {
  if (monthParam) {
    const [y, m] = monthParam.split('-').map(Number);
    return { year: y, monthIndex: m - 1 };
  }
  const now = new Date();
  return { year: now.getUTCFullYear(), monthIndex: now.getUTCMonth() };
}

function computeChangePercent(currentPaise, previousPaise) {
  assertSafePaise(currentPaise);
  assertSafePaise(previousPaise);
  if (previousPaise === 0) return null;

  return Number((((currentPaise - previousPaise) / previousPaise) * 100).toFixed(2));
}

function paiseToAmount(paise) {
  return Number(paiseToRupeeString(assertSafePaise(paise)));
}

/**
 * Computes all Dashboard KPIs, monthly summary, 6-month Cash Flow series,
 * category expense breakdown, and recent transactions scoped strictly to userId.
 * @param {string} userId
 * @param {{ month?: string, recentLimit: number }} query
 */
export async function getDashboardSummary(userId, { month, recentLimit }) {
  const userObjectId = new mongoose.Types.ObjectId(userId);
  const { year, monthIndex } = resolveTargetMonth(month);

  const targetStart = new Date(Date.UTC(year, monthIndex, 1));
  const targetEnd = new Date(Date.UTC(year, monthIndex + 1, 1));
  const prevStart = new Date(Date.UTC(year, monthIndex - 1, 1));
  const sixMonthStart = new Date(Date.UTC(year, monthIndex - 5, 1));

  const targetMonthStr = formatYearMonth(targetStart);
  const prevMonthStr = formatYearMonth(prevStart);

  const [overallAgg, cashFlowAgg, categoryAgg, recentDocs] = await Promise.all([
    Transaction.aggregate([
      { $match: { userId: userObjectId } },
      {
        $group: {
          _id: '$type',
          totalPaise: { $sum: '$amountPaise' },
        },
      },
    ]),
    Transaction.aggregate([
      {
        $match: {
          userId: userObjectId,
          date: { $gte: sixMonthStart, $lt: targetEnd },
        },
      },
      {
        $group: {
          _id: {
            year: { $year: { date: '$date', timezone: 'UTC' } },
            month: { $month: { date: '$date', timezone: 'UTC' } },
            type: '$type',
          },
          totalPaise: { $sum: '$amountPaise' },
        },
      },
    ]),
    Transaction.aggregate([
      {
        $match: {
          userId: userObjectId,
          type: 'expense',
          date: { $gte: targetStart, $lt: targetEnd },
        },
      },
      {
        $group: {
          _id: '$categoryId',
          totalPaise: { $sum: '$amountPaise' },
          transactionCount: { $sum: 1 },
        },
      },
      {
        $lookup: {
          from: Category.collection.name,
          localField: '_id',
          foreignField: '_id',
          as: 'category',
        },
      },
      { $unwind: '$category' },
      { $sort: { totalPaise: -1, 'category.name': 1 } },
    ]),
    Transaction.find({ userId: userObjectId })
      .sort({ date: -1, createdAt: -1, _id: -1 })
      .limit(recentLimit)
      .populate('categoryId', 'name slug type'),
  ]);

  let totalIncomePaise = 0;
  let totalExpensesPaise = 0;
  for (const row of overallAgg) {
    if (row._id === 'income') totalIncomePaise = assertSafePaise(row.totalPaise);
    if (row._id === 'expense') totalExpensesPaise = assertSafePaise(row.totalPaise);
  }
  const availableBalancePaise = assertSafePaise(totalIncomePaise - totalExpensesPaise);

  const monthlyTotalsMap = new Map();
  for (const row of cashFlowAgg) {
    const key = `${row._id.year}-${String(row._id.month).padStart(2, '0')}`;
    const entry = monthlyTotalsMap.get(key) || { incomePaise: 0, expensesPaise: 0 };
    if (row._id.type === 'income') entry.incomePaise = assertSafePaise(row.totalPaise);
    if (row._id.type === 'expense') entry.expensesPaise = assertSafePaise(row.totalPaise);
    monthlyTotalsMap.set(key, entry);
  }

  const targetMonthTotals = monthlyTotalsMap.get(targetMonthStr) || {
    incomePaise: 0,
    expensesPaise: 0,
  };
  const prevMonthTotals = monthlyTotalsMap.get(prevMonthStr) || {
    incomePaise: 0,
    expensesPaise: 0,
  };

  const monthNetPaise = assertSafePaise(
    targetMonthTotals.incomePaise - targetMonthTotals.expensesPaise
  );

  const monthlyCashFlow =
    cashFlowAgg.length === 0
      ? []
      : Array.from({ length: 6 }, (_, idx) => {
          const d = new Date(Date.UTC(year, monthIndex - 5 + idx, 1));
          const key = formatYearMonth(d);
          const totals = monthlyTotalsMap.get(key) || { incomePaise: 0, expensesPaise: 0 };
          return {
            month: key,
            label: MONTH_LABELS[d.getUTCMonth()],
            incomePaise: totals.incomePaise,
            income: paiseToAmount(totals.incomePaise),
            expensesPaise: totals.expensesPaise,
            expenses: paiseToAmount(totals.expensesPaise),
          };
        });

  const targetExpensesTotal = targetMonthTotals.expensesPaise;
  const categoryExpenseBreakdown = categoryAgg.map((row) => {
    const totalPaise = assertSafePaise(row.totalPaise);
    const percentage =
      targetExpensesTotal > 0 ? Number(((totalPaise / targetExpensesTotal) * 100).toFixed(2)) : 0;

    return {
      categoryId: String(row._id),
      name: row.category.name,
      slug: row.category.slug,
      totalPaise,
      total: paiseToAmount(totalPaise),
      percentage,
      transactionCount: row.transactionCount,
    };
  });

  return {
    overall: {
      totalIncomePaise,
      totalIncome: paiseToAmount(totalIncomePaise),
      totalExpensesPaise,
      totalExpenses: paiseToAmount(totalExpensesPaise),
      availableBalancePaise,
      availableBalance: paiseToAmount(availableBalancePaise),
    },
    monthlySummary: {
      month: targetMonthStr,
      incomePaise: targetMonthTotals.incomePaise,
      income: paiseToAmount(targetMonthTotals.incomePaise),
      expensesPaise: targetMonthTotals.expensesPaise,
      expenses: paiseToAmount(targetMonthTotals.expensesPaise),
      netPaise: monthNetPaise,
      net: paiseToAmount(monthNetPaise),
      previousMonth: {
        month: prevMonthStr,
        incomePaise: prevMonthTotals.incomePaise,
        income: paiseToAmount(prevMonthTotals.incomePaise),
        expensesPaise: prevMonthTotals.expensesPaise,
        expenses: paiseToAmount(prevMonthTotals.expensesPaise),
      },
      incomeChangePercent: computeChangePercent(
        targetMonthTotals.incomePaise,
        prevMonthTotals.incomePaise
      ),
      expenseChangePercent: computeChangePercent(
        targetMonthTotals.expensesPaise,
        prevMonthTotals.expensesPaise
      ),
    },
    monthlyCashFlow,
    categoryExpenseBreakdown,
    recentTransactions: recentDocs.map(toTransactionDto),
  };
}
