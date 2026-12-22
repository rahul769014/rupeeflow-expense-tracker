import mongoose from 'mongoose';
import Transaction from '../models/Transaction.js';
import Category from '../models/Category.js';
import { assertSafePaise, paiseToRupeeString } from '../utils/money.js';
import { AppError } from '../utils/AppError.js';

export const REPORT_EXPORT_LIMIT = 10000;
const DAY = 86400000;
const utc = (year, month, day = 1) => new Date(Date.UTC(year, month, day));
const daysInMonth = (year, month) => utc(year, month + 1, 0).getUTCDate();
const iso = date => date.toISOString();

export function resolveReportPeriod({ period, year, month }, now = new Date()) {
  const currentYear = now.getUTCFullYear();
  const currentMonth = now.getUTCMonth();
  const today = now.getUTCDate();
  const index = period === 'month' ? month - 1 : 0;
  if (year > currentYear || (year === currentYear && period === 'month' && index > currentMonth)) {
    throw new AppError('Future periods are unavailable', 400);
  }
  const start = utc(year, index);
  const end = period === 'month' ? utc(year, index + 1) : utc(year + 1, 0);
  const incomplete = year === currentYear && (period === 'year' || index === currentMonth);
  const cutoff = incomplete ? utc(currentYear, currentMonth, today + 1) : end;
  const previousStart = period === 'month' ? utc(year, index - 1) : utc(year - 1, 0);
  let previousEnd = start;
  if (incomplete) {
    if (period === 'month') {
      const py = previousStart.getUTCFullYear(), pm = previousStart.getUTCMonth();
      previousEnd = utc(py, pm, Math.min(today, daysInMonth(py, pm)) + 1);
    } else {
      previousEnd = utc(year - 1, currentMonth, Math.min(today, daysInMonth(year - 1, currentMonth)) + 1);
    }
  }
  return { period, year, ...(period === 'month' ? { month } : {}), start, end, cutoff,
    previousStart, previousEnd, incomplete };
}

function totals(rows = []) {
  let incomePaise = 0, expensesPaise = 0, count = 0;
  for (const row of rows) {
    const value = assertSafePaise(row.totalPaise);
    if (row._id === 'income') incomePaise = value;
    if (row._id === 'expense') expensesPaise = value;
    count += row.count;
  }
  const moneyLeftPaise = assertSafePaise(incomePaise - expensesPaise);
  return { incomePaise, expensesPaise, moneyLeftPaise, count,
    savingsRate: incomePaise === 0 ? null : Number((moneyLeftPaise / incomePaise * 100).toFixed(2)) };
}

function change(current, previous) {
  const differencePaise = assertSafePaise(current - previous);
  return { differencePaise, percent: previous === 0 ? null : Number((differencePaise / previous * 100).toFixed(2)) };
}

function categoryFilter(userId, ids) {
  return { _id: { $in: ids }, $or: [{ userId: null }, { userId }] };
}

export async function getSpendingReport(userId, query, now = new Date()) {
  const p = resolveReportPeriod(query, now);
  const owner = new mongoose.Types.ObjectId(userId);
  const inRange = (start, end) => ({ date: { $gte: start, $lt: end } });
  const groupType = { $group: { _id: '$type', totalPaise: { $sum: '$amountPaise' }, count: { $sum: 1 } } };
  const datePart = p.period === 'month'
    ? { $dayOfMonth: { date: '$date', timezone: 'UTC' } }
    : { $month: { date: '$date', timezone: 'UTC' } };
  const [result] = await Transaction.aggregate([
    { $match: { userId: owner, deletedAt: null, date: { $gte: p.previousStart, $lt: p.cutoff } } },
    { $facet: {
      current: [{ $match: inRange(p.start, p.cutoff) }, groupType],
      previous: [{ $match: inRange(p.previousStart, p.previousEnd) }, groupType],
      categories: [{ $match: { ...inRange(p.start, p.cutoff), type: 'expense' } },
        { $group: { _id: '$categoryId', totalPaise: { $sum: '$amountPaise' }, count: { $sum: 1 } } },
        { $sort: { totalPaise: -1, _id: 1 } }],
      trend: [{ $match: inRange(p.start, p.cutoff) },
        { $group: { _id: { bucket: datePart, type: '$type' }, totalPaise: { $sum: '$amountPaise' }, count: { $sum: 1 } } }],
    } },
  ]).option({ maxTimeMS: 10000 });
  const current = totals(result.current), previous = totals(result.previous);
  const ids = result.categories.map(row => row._id);
  const categories = await Category.find(categoryFilter(owner, ids)).select('name slug').lean();
  const names = new Map(categories.map(c => [String(c._id), c]));
  const breakdown = result.categories.map(row => ({ categoryId: row._id ? String(row._id) : null,
    name: names.get(String(row._id))?.name || 'Unknown category', slug: names.get(String(row._id))?.slug, totalPaise: assertSafePaise(row.totalPaise),
    count: row.count, share: current.expensesPaise ? Number((row.totalPaise / current.expensesPaise * 100).toFixed(2)) : null }));
  const buckets = p.period === 'month'
    ? (p.cutoff.getTime() - p.start.getTime()) / DAY
    : p.incomplete ? now.getUTCMonth() + 1 : 12;
  const grouped = new Map();
  for (const row of result.trend) {
    const list = grouped.get(row._id.bucket) || [];
    list.push({ ...row, _id: row._id.type });
    grouped.set(row._id.bucket, list);
  }
  const trend = Array.from({ length: buckets }, (_, i) => ({ bucket: i + 1, ...totals(grouped.get(i + 1)) }));
  return {
    period: { ...p, start: iso(p.start), end: iso(p.end), cutoff: iso(p.cutoff),
      previousStart: iso(p.previousStart), previousEnd: iso(p.previousEnd), timezone: 'UTC' },
    current, previous, breakdown, trend,
    comparison: {
      income: change(current.incomePaise, previous.incomePaise),
      expenses: change(current.expensesPaise, previous.expensesPaise),
      moneyLeft: change(current.moneyLeftPaise, previous.moneyLeftPaise),
    },
  };
}

export function csvCell(value) {
  const raw = String(value ?? '');
  const dangerous = /^[\s\u0000-\u001f\u007f-\u009f]*[=+\-@]/u.test(raw) || /^[\t\r\n]/.test(raw);
  return '"' + (dangerous ? "'" + raw : raw).replace(/"/g, '""') + '"';
}

export async function exportSpendingCsv(userId, query, now = new Date()) {
  const p = resolveReportPeriod(query, now);
  const owner = new mongoose.Types.ObjectId(userId);
  const rows = await Transaction.find({ userId: owner, deletedAt: null, date: { $gte: p.start, $lt: p.cutoff } })
    .select('date type title categoryId amountPaise').sort({ date: 1, _id: 1 })
    .limit(REPORT_EXPORT_LIMIT + 1).maxTimeMS(10000).lean();
  if (rows.length > REPORT_EXPORT_LIMIT) throw new AppError('Export exceeds the 10,000 transaction limit', 413);
  const cats = await Category.find(categoryFilter(owner, [...new Set(rows.map(r => String(r.categoryId)))]))
    .select('name slug').lean();
  const names = new Map(cats.map(c => [String(c._id), c.name]));
  const lines = [['Date (UTC)', 'Type', 'Title', 'Category', 'Amount (INR)'].map(csvCell).join(',')];
  for (const row of rows) {
    lines.push([row.date.toISOString().slice(0, 10), row.type, row.title, names.get(String(row.categoryId)) || 'Unknown category',
      paiseToRupeeString(assertSafePaise(row.amountPaise))].map(csvCell).join(','));
  }
  return lines.join('\r\n');
}

export const SPENDING_COMPARISON_MAX_CUSTOM_DAYS = 366;
const comparisonError = message => { throw new AppError(message, 400); };

function parseDateOnly(value) {
  if (typeof value !== 'string') comparisonError('Invalid comparison date');
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) comparisonError('Invalid comparison date');
  const [, year, month, day] = match.map(Number);
  if (year < 1900 || year > 9998) comparisonError('Invalid comparison date');
  const date = utc(year, month - 1, day);
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day)
    comparisonError('Invalid comparison date');
  return date;
}

export function resolveSpendingComparisonPeriods(query, now = new Date()) {
  if (query.period === 'month' || query.period === 'year') {
    const reportPeriod = resolveReportPeriod(query, now);
    return {
      mode: query.period,
      timezone: 'UTC',
      current: { start: reportPeriod.start, end: reportPeriod.end, effectiveCutoff: reportPeriod.cutoff, incomplete: reportPeriod.incomplete },
      comparison: { start: reportPeriod.previousStart, end: reportPeriod.start,
        effectiveCutoff: reportPeriod.previousEnd, incomplete: reportPeriod.incomplete },
    };
  }
  if (query.period !== 'custom') comparisonError('Invalid comparison period');

  const currentStart = parseDateOnly(query.startDate);
  const currentLastDay = parseDateOnly(query.endDate);
  const comparisonStart = parseDateOnly(query.compareStartDate);
  const comparisonLastDay = parseDateOnly(query.compareEndDate);
  const currentEnd = utc(currentLastDay.getUTCFullYear(), currentLastDay.getUTCMonth(), currentLastDay.getUTCDate() + 1);
  const comparisonEnd = utc(comparisonLastDay.getUTCFullYear(), comparisonLastDay.getUTCMonth(), comparisonLastDay.getUTCDate() + 1);
  const currentDays = (currentEnd.getTime() - currentStart.getTime()) / DAY;
  const comparisonDays = (comparisonEnd.getTime() - comparisonStart.getTime()) / DAY;
  if (currentDays < 1 || comparisonDays < 1) comparisonError('Comparison period end must not precede its start');
  if (currentDays > SPENDING_COMPARISON_MAX_CUSTOM_DAYS || comparisonDays > SPENDING_COMPARISON_MAX_CUSTOM_DAYS)
    comparisonError('Custom comparison periods cannot exceed 366 days');
  if (currentDays !== comparisonDays) comparisonError('Custom comparison periods must have equal duration');
  if (currentStart < comparisonEnd && comparisonStart < currentEnd)
    comparisonError('Custom comparison periods must not overlap');

  const todayStart = utc(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  if (currentLastDay > todayStart || comparisonLastDay > todayStart)
    comparisonError('Future comparison dates are unavailable');
  return {
    mode: 'custom',
    timezone: 'UTC',
    current: { start: currentStart, end: currentEnd, effectiveCutoff: currentEnd,
      incomplete: currentLastDay.getTime() === todayStart.getTime() },
    comparison: { start: comparisonStart, end: comparisonEnd, effectiveCutoff: comparisonEnd,
      incomplete: comparisonLastDay.getTime() === todayStart.getTime() },
  };
}

export function buildSpendingComparisonMatch(userId, periods) {
  const owner = new mongoose.Types.ObjectId(userId);
  return {
    userId: owner,
    deletedAt: null,
    $or: [periods.current, periods.comparison].map(period => ({
      date: { $gte: period.start, $lt: period.effectiveCutoff },
    })),
  };
}

function periodSummary(rows, key) {
  return totals(rows.filter(row => row._id.period === key).map(row => ({
    _id: row._id.type, totalPaise: row.totalPaise, count: row.count,
  })));
}

function percentChange(current, baseline) {
  const differencePaise = assertSafePaise(current - baseline);
  return { differencePaise,
    percentChange: baseline > 0 ? Number((differencePaise / baseline * 100).toFixed(2)) : null };
}

function insightResults(current, comparison, changes, categories) {
  if (current.count === 0 && comparison.count === 0) return [{ code: 'NO_ACTIVITY' }];
  const insights = [];
  const expenseChange = changes.expenses;
  if (expenseChange.differencePaise !== 0) {
    insights.push({ code: expenseChange.differencePaise > 0 ? 'EXPENSES_INCREASED' : 'EXPENSES_DECREASED', ...expenseChange });
  }
  const leadingCategory = categories.filter(item => item.differencePaise !== 0)
    .sort((a, b) => Math.abs(b.differencePaise) - Math.abs(a.differencePaise)
      || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)
      || String(a.categoryId || '').localeCompare(String(b.categoryId || '')))[0];
  if (leadingCategory) {
    insights.push({
      code: leadingCategory.differencePaise > 0 ? 'CATEGORY_SPENDING_INCREASED' : 'CATEGORY_SPENDING_DECREASED',
      categoryId: leadingCategory.categoryId, categoryName: leadingCategory.name,
      differencePaise: leadingCategory.differencePaise, percentChange: leadingCategory.percentChange,
    });
  }
  const rateChange = changes.savingsRate.differencePercentagePoints;
  if (rateChange !== null && rateChange !== 0) {
    insights.push({ code: rateChange > 0 ? 'SAVINGS_RATE_INCREASED' : 'SAVINGS_RATE_DECREASED',
      differencePercentagePoints: rateChange });
  } else if (changes.income.differencePaise !== 0) {
    insights.push({ code: changes.income.differencePaise > 0 ? 'INCOME_INCREASED' : 'INCOME_DECREASED', ...changes.income });
  }
  return insights.length ? insights.slice(0, 3) : [{ code: 'NO_CHANGE' }];
}

function periodDto(period) {
  return { startUtc: iso(period.start), endExclusiveUtc: iso(period.end),
    effectiveCutoffUtc: iso(period.effectiveCutoff), incomplete: period.incomplete };
}

export async function getSpendingComparison(userId, query, now = new Date()) {
  const periods = resolveSpendingComparisonPeriods(query, now);
  const currentWindow = periods.current;
  const comparisonWindow = periods.comparison;
  const inWindow = window => ({ $and: [
    { $gte: ['$date', window.start] }, { $lt: ['$date', window.effectiveCutoff] },
  ] });
  const [aggregated] = await Transaction.aggregate([
    { $match: buildSpendingComparisonMatch(userId, periods) },
    { $addFields: { comparisonPeriod: { $cond: [inWindow(currentWindow), 'current', 'comparison'] } } },
    { $facet: {
      totals: [{ $group: { _id: { period: '$comparisonPeriod', type: '$type' },
        totalPaise: { $sum: '$amountPaise' }, count: { $sum: 1 } } }],
      categories: [{ $match: { type: 'expense' } },
        { $group: { _id: { period: '$comparisonPeriod', categoryId: '$categoryId' },
          totalPaise: { $sum: '$amountPaise' }, count: { $sum: 1 } } }],
    } },
  ]).option({ maxTimeMS: 10000 });

  const totalRows = aggregated?.totals || [];
  const current = periodSummary(totalRows, 'current');
  const comparison = periodSummary(totalRows, 'comparison');
  const categoryRows = aggregated?.categories || [];
  const ids = [...new Set(categoryRows.map(row => row._id.categoryId).filter(Boolean).map(String))]
    .filter(id => mongoose.Types.ObjectId.isValid(id)).map(id => new mongoose.Types.ObjectId(id));
  const categoryDocs = ids.length ? await Category.find(categoryFilter(new mongoose.Types.ObjectId(userId), ids))
    .select('name').lean() : [];
  const names = new Map(categoryDocs.map(category => [String(category._id), category.name]));
  const byCategory = new Map();
  for (const row of categoryRows) {
    const categoryId = row._id.categoryId ? String(row._id.categoryId) : null;
    const key = categoryId || '__unknown__';
    const item = byCategory.get(key) || { categoryId, currentExpensesPaise: 0, comparisonExpensesPaise: 0, currentCount: 0, comparisonCount: 0 };
    if (row._id.period === 'current') {
      item.currentExpensesPaise = assertSafePaise(row.totalPaise); item.currentCount = row.count;
    } else {
      item.comparisonExpensesPaise = assertSafePaise(row.totalPaise); item.comparisonCount = row.count;
    }
    byCategory.set(key, item);
  }
  const categories = [...byCategory.values()].map(item => {
    const differencePaise = assertSafePaise(item.currentExpensesPaise - item.comparisonExpensesPaise);
    return { ...item, name: item.categoryId ? (names.get(item.categoryId) || 'Unknown category') : 'Unknown category',
      differencePaise, percentChange: item.comparisonExpensesPaise > 0
        ? Number((differencePaise / item.comparisonExpensesPaise * 100).toFixed(2)) : null };
  });
  const categoryCurrentTotal = assertSafePaise(categories.reduce((sum, item) => sum + item.currentExpensesPaise, 0));
  const categoryComparisonTotal = assertSafePaise(categories.reduce((sum, item) => sum + item.comparisonExpensesPaise, 0));
  if (categoryCurrentTotal !== current.expensesPaise || categoryComparisonTotal !== comparison.expensesPaise)
    throw new AppError('Spending comparison totals could not be reconciled', 500);
  categories.sort((a, b) => Math.abs(b.differencePaise) - Math.abs(a.differencePaise)
    || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)
    || String(a.categoryId || '').localeCompare(String(b.categoryId || '')));

  const changes = {
    income: percentChange(current.incomePaise, comparison.incomePaise),
    expenses: percentChange(current.expensesPaise, comparison.expensesPaise),
    moneyLeft: { differencePaise: assertSafePaise(current.moneyLeftPaise - comparison.moneyLeftPaise) },
    savingsRate: { differencePercentagePoints: current.savingsRate === null || comparison.savingsRate === null
      ? null : Number((current.savingsRate - comparison.savingsRate).toFixed(2)) },
  };
  return {
    periods: { mode: periods.mode, timezone: periods.timezone,
      current: periodDto(currentWindow), comparison: periodDto(comparisonWindow) },
    current, comparison, changes, categories,
    insights: insightResults(current, comparison, changes, categories),
  };
}

export const PDF_EXPORT_CATEGORY_LIMIT = 100;

function pdfCategoryName(value) {
  return String(value || 'Unknown category').replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ')
    .replace(/\s+/g, ' ').trim().slice(0, 100) || 'Unknown category';
}

function pdfComparisonDto(value) {
  return {
    periods: value.periods,
    current: value.current,
    comparison: value.comparison,
    changes: value.changes,
    categories: value.categories.map(item => ({
      name: pdfCategoryName(item.name),
      currentExpensesPaise: item.currentExpensesPaise,
      comparisonExpensesPaise: item.comparisonExpensesPaise,
      currentCount: item.currentCount,
      comparisonCount: item.comparisonCount,
      differencePaise: item.differencePaise,
      percentChange: item.percentChange,
    })),
    insights: value.insights.map(item => ({
      code: item.code,
      ...(item.categoryName ? { categoryName: pdfCategoryName(item.categoryName) } : {}),
      ...(item.differencePaise !== undefined ? { differencePaise: item.differencePaise } : {}),
      ...(item.percentChange !== undefined ? { percentChange: item.percentChange } : {}),
      ...(item.differencePercentagePoints !== undefined
        ? { differencePercentagePoints: item.differencePercentagePoints } : {}),
    })),
  };
}

export async function getSpendingPdfExportData(userId, query, now = new Date()) {
  const { comparison: comparisonMode, startDate, endDate, compareStartDate, compareEndDate, ...reportQuery } = query;
  let comparisonQuery;
  if (comparisonMode === 'previous') comparisonQuery = reportQuery;
  if (comparisonMode === 'custom') comparisonQuery = {
    period: 'custom', startDate, endDate, compareStartDate, compareEndDate,
  };
  if (comparisonQuery?.period === 'custom') resolveSpendingComparisonPeriods(comparisonQuery, now);

  const report = await getSpendingReport(userId, reportQuery, now);
  const comparison = comparisonQuery ? await getSpendingComparison(userId, comparisonQuery, now) : undefined;
  if (report.breakdown.length > PDF_EXPORT_CATEGORY_LIMIT) {
    throw new AppError('PDF report exceeds the 100-category limit', 413);
  }
  if (comparison?.categories.length > PDF_EXPORT_CATEGORY_LIMIT) {
    throw new AppError('PDF comparison exceeds the 100-category limit', 413);
  }

  return {
    generatedAtUtc: now.toISOString(),
    timezone: 'UTC',
    report: {
      period: report.period,
      current: report.current,
      previous: report.previous,
      changes: report.comparison,
      categories: report.breakdown.map(item => ({
        name: pdfCategoryName(item.name), totalPaise: item.totalPaise,
        count: item.count, share: item.share,
      })),
      trend: report.trend,
    },
    ...(comparison ? { comparison: pdfComparisonDto(comparison) } : {}),
  };
}
