import { assertSafePaise } from '../utils/money.js';

const DAY_MS = 86400000;
const utcMonth = (date, offset = 0) => new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + offset, 1));
function safeBigInt(value) {
  const number = Number(value);
  if (!Number.isSafeInteger(number)) throw new Error('Financial total exceeds safe integer paise limits');
  return number;
}
export function addPaise(...values) {
  return safeBigInt(values.reduce((sum, value) => sum + BigInt(assertSafePaise(value)), 0n));
}
export function subtractPaise(left, right) {
  return safeBigInt(BigInt(assertSafePaise(left)) - BigInt(assertSafePaise(right)));
}
function groupedTotal(rows = [], type) {
  return addPaise(...rows.filter(row => row._id === type).map(row => row.totalPaise));
}
function groupedCount(rows = [], type) {
  return rows.filter(row => row._id === type).reduce((sum, row) => sum + (row.count || 0), 0);
}
function daysInMonth(date) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
}
function historyMetrics(rows, historyStart, monthStart) {
  const monthKeys = [];
  for (let date = new Date(historyStart); date < monthStart; date = utcMonth(date, 1)) {
    monthKeys.push(date.toISOString().slice(0, 7));
  }
  const months = new Map(monthKeys.map(key => [key, { income: 0, expense: 0, count: 0 }]));
  for (const row of rows || []) {
    const month = months.get(row._id.month);
    if (!month) continue;
    if (row._id.type === 'income') month.income = assertSafePaise(row.totalPaise);
    if (row._id.type === 'expense') month.expense = assertSafePaise(row.totalPaise);
    month.count += row.count || 0;
  }
  const monthsWithRecords = [...months.values()].filter(month => month.count > 0).length;
  const transactionCount = [...months.values()].reduce((sum, month) => sum + month.count, 0);
  const totalSurplus = addPaise(...[...months.values()].map(month => subtractPaise(month.income, month.expense)));
  return {
    months: monthKeys.length,
    monthsWithRecords,
    transactionCount,
    averageMonthlySurplusPaise: transactionCount ? safeBigInt(BigInt(totalSurplus) / BigInt(Math.max(1, monthKeys.length))) : null,
  };
}

export function calculateMoneyGuideMetrics(data, now = new Date()) {
  const todayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const tomorrow = new Date(todayStart.getTime() + DAY_MS);
  const monthStart = utcMonth(now);
  const nextMonth = utcMonth(now, 1);
  const previousMonthStart = utcMonth(now, -1);
  const elapsedPreviousEnd = new Date(Date.UTC(previousMonthStart.getUTCFullYear(), previousMonthStart.getUTCMonth(),
    Math.min(now.getUTCDate(), new Date(Date.UTC(previousMonthStart.getUTCFullYear(), previousMonthStart.getUTCMonth() + 1, 0)).getUTCDate()) + 1));
  const historyStart = utcMonth(now, -3);
  const upcomingEnd = new Date(tomorrow.getTime() + 30 * DAY_MS);
  const todayTotals = data.asOfToday || [];
  const currentTotals = data.currentMonth || [];
  const previousTotals = data.previousMonth || [];
  const upcoming = data.upcomingExpenses || [];
  const currentIncomePaise = groupedTotal(currentTotals, 'income');
  const currentExpensesPaise = groupedTotal(currentTotals, 'expense');
  const availableNowPaise = subtractPaise(groupedTotal(todayTotals, 'income'), groupedTotal(todayTotals, 'expense'));
  const upcomingExpensesPaise = addPaise(...upcoming.map(row => row.totalPaise));
  const previousIncomePaise = groupedTotal(previousTotals, 'income');
  const previousExpensesPaise = groupedTotal(previousTotals, 'expense');
  const currentMonthExpenseCount = groupedCount(currentTotals, 'expense');
  const currentMonthIncomeCount = groupedCount(currentTotals, 'income');
  const daysElapsed = now.getUTCDate();
  const monthDays = daysInMonth(now);
  const currentCategories = (data.currentCategories || []).map(row => ({
    id: String(row._id), name: row.name || 'Unknown category', slug: row.slug || null,
    totalPaise: assertSafePaise(row.totalPaise), count: row.count || 0,
  })).sort((a, b) => b.totalPaise - a.totalPaise);
  const previousCategories = (data.previousCategories || []).map(row => ({
    id: String(row._id), name: row.name || 'Unknown category', totalPaise: assertSafePaise(row.totalPaise),
  }));
  return {
    generatedAt: now.toISOString(), timezone: 'UTC',
    period: { start: monthStart.toISOString(), cutoff: tomorrow.toISOString(), monthDays, daysElapsed },
    hasRecordedData: groupedCount(todayTotals, 'income') + groupedCount(todayTotals, 'expense') > 0 ||
      currentMonthExpenseCount + currentMonthIncomeCount > 0 || upcoming.some(row => row.count > 0),
    recordedThroughToday: { incomePaise: groupedTotal(todayTotals, 'income'), expensesPaise: groupedTotal(todayTotals, 'expense'),
      availableNowPaise, transactionCount: groupedCount(todayTotals, 'income') + groupedCount(todayTotals, 'expense') },
    upcoming: { start: tomorrow.toISOString(), end: upcomingEnd.toISOString(), expensesPaise: upcomingExpensesPaise,
      transactionCount: upcoming.reduce((sum, row) => sum + (row.count || 0), 0),
      categories: upcoming.map(row => ({ id: String(row._id), name: row.name || 'Unknown category', totalPaise: assertSafePaise(row.totalPaise), count: row.count || 0 })) },
    currentMonth: { incomePaise: currentIncomePaise, expensesPaise: currentExpensesPaise,
      remainingPaise: subtractPaise(currentIncomePaise, currentExpensesPaise), incomeCount: currentMonthIncomeCount,
      expenseCount: currentMonthExpenseCount },
    previousComparable: { start: previousMonthStart.toISOString(), end: elapsedPreviousEnd.toISOString(),
      incomePaise: previousIncomePaise, expensesPaise: previousExpensesPaise,
      remainingPaise: subtractPaise(previousIncomePaise, previousExpensesPaise) },
    currentCategories, previousCategories,
    history: historyMetrics(data.history, historyStart, monthStart),
    availableAfterUpcomingPaise: subtractPaise(availableNowPaise, upcomingExpensesPaise),
    assumptions: ['Only active transactions owned by this account are counted.',
      'Future-dated income is not treated as available cash.',
      'Recorded expenses in the next 30 UTC calendar days are treated as upcoming obligations.'],
  };
}

export function planBudget(metrics, monthlyLimitPaise) {
  assertSafePaise(monthlyLimitPaise);
  const current = metrics.currentMonth.expensesPaise;
  if (!metrics.currentMonth.expenseCount) return { status: 'insufficient_data', spentPaise: current,
    remainingPaise: monthlyLimitPaise, projectedMonthEndPaise: null };
  const projectedMonthEndPaise = safeBigInt((BigInt(current) * BigInt(metrics.period.monthDays) + BigInt(metrics.period.daysElapsed) - 1n) /
    BigInt(metrics.period.daysElapsed));
  return { status: current > monthlyLimitPaise ? 'over_budget' : projectedMonthEndPaise > monthlyLimitPaise ? 'projected_over_budget' : 'within_projection',
    spentPaise: current, remainingPaise: subtractPaise(monthlyLimitPaise, current), projectedMonthEndPaise };
}

export function assessPurchase(metrics, purchasePaise) {
  assertSafePaise(purchasePaise);
  if (!metrics.hasRecordedData) return { status: 'insufficient_data', purchasePaise,
    availableAfterUpcomingPaise: metrics.availableAfterUpcomingPaise, afterPurchasePaise: null };
  const afterPurchasePaise = subtractPaise(metrics.availableAfterUpcomingPaise, purchasePaise);
  const status = metrics.availableAfterUpcomingPaise < purchasePaise ? 'outside_recorded_estimate'
    : afterPurchasePaise === 0 ? 'uses_all_estimated_available_money' : 'within_recorded_estimate';
  return { status, purchasePaise, availableAfterUpcomingPaise: metrics.availableAfterUpcomingPaise, afterPurchasePaise };
}

export function planSavings(metrics, targetPaise, months) {
  assertSafePaise(targetPaise);
  if (!Number.isInteger(months) || months < 1 || months > 120) throw new Error('Savings timeline must be 1 to 120 months');
  const requiredMonthlyPaise = safeBigInt((BigInt(targetPaise) + BigInt(months) - 1n) / BigInt(months));
  const average = metrics.history.averageMonthlySurplusPaise;
  const status = average === null ? 'insufficient_data' : average <= 0 ? 'not_supported_by_recent_records'
    : requiredMonthlyPaise > average ? 'above_recent_recorded_pace' : 'within_recent_recorded_pace';
  return { status, targetPaise, months, requiredMonthlyPaise, averageMonthlySurplusPaise: average,
    monthlyGapPaise: average === null ? null : subtractPaise(requiredMonthlyPaise, average),
    assumption: 'No interest, investment return, inflation or future income is assumed.' };
}
