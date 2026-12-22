import mongoose from 'mongoose';
import Category from '../models/Category.js';
import Transaction from '../models/Transaction.js';
import User from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { computeProSubscriptionState } from './userService.js';
import { calculateMoneyGuideMetrics } from './moneyGuideCalculations.js';
import { createRuleBasedGuidance } from './moneyGuideRules.js';
import { detectMoneyGuideIntent } from './moneyGuideIntent.js';
import { getResolvedAiEntitlement } from './aiEntitlementService.js';

const utc = (year, month, day = 1) => new Date(Date.UTC(year, month, day));
const daysInMonth = date => utc(date.getUTCFullYear(), date.getUTCMonth() + 1, 0).getUTCDate();
function typeGroup() {
  return { $group: { _id: '$type', totalPaise: { $sum: '$amountPaise' }, count: { $sum: 1 } } };
}
function categoryGroup() {
  return [{ $group: { _id: '$categoryId', totalPaise: { $sum: '$amountPaise' }, count: { $sum: 1 } } },
    { $sort: { totalPaise: -1, _id: 1 } }];
}
function categoryNames(rows, categories) {
  const names = new Map(categories.map(category => [String(category._id), category]));
  return rows.map(row => ({ ...row, name: names.get(String(row._id))?.name || 'Unknown category',
    slug: names.get(String(row._id))?.slug || null }));
}

export async function getMoneyGuideGuidance(userId, request, now = new Date()) {
  const owner = new mongoose.Types.ObjectId(userId);
  let resolvedRequest = request;
  let detectedIntent = null;
  let userForIntent = null;
  if (request.tool === 'askAi') {
    detectedIntent = detectMoneyGuideIntent(request.question);
    userForIntent = await User.findOne({ _id: owner }).select('isPro proUpgradedAt proExpiresAt').lean();
    if (!userForIntent) throw new AppError('Account not found', 404);
    const entitlement = await getResolvedAiEntitlement(userForIntent, now);
    if (detectedIntent.status === 'clarification') return {
      tool: 'askAi', mode: 'clarification', label: 'More information needed', title: 'Let’s make this clear',
      summary: detectedIntent.clarifyingQuestion, clarifyingQuestion: detectedIntent.clarifyingQuestion,
      reason: detectedIntent.reason, facts: [], assumptions: [], recommendations: [], aiConnected: false,
      generatedAt: now.toISOString(), timezone: 'UTC', entitlement, metrics: null,
    };
    resolvedRequest = { tool: detectedIntent.tool,
      ...(detectedIntent.amountPaise === undefined ? {} : { amountPaise: detectedIntent.amountPaise }),
      ...(detectedIntent.comparisonAmountPaise === undefined ? {} : { comparisonAmountPaise: detectedIntent.comparisonAmountPaise }),
      ...(detectedIntent.months === undefined ? {} : { months: detectedIntent.months }) };
  }
  const todayStart = utc(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const tomorrow = new Date(todayStart.getTime() + 86400000);
  const monthStart = utc(now.getUTCFullYear(), now.getUTCMonth());
  const previousStart = utc(now.getUTCFullYear(), now.getUTCMonth() - 1);
  const previousEnd = utc(previousStart.getUTCFullYear(), previousStart.getUTCMonth(),
    Math.min(now.getUTCDate(), daysInMonth(previousStart)) + 1);
  const historyStart = utc(now.getUTCFullYear(), now.getUTCMonth() - 3);
  const upcomingEnd = new Date(tomorrow.getTime() + 30 * 86400000);
  const [user, [aggregates]] = await Promise.all([
    userForIntent ? Promise.resolve(userForIntent) : User.findOne({ _id: owner }).select('isPro proUpgradedAt proExpiresAt').lean(),
    Transaction.aggregate([
      { $match: { userId: owner, deletedAt: null, date: { $lt: upcomingEnd } } },
      { $facet: {
        asOfToday: [{ $match: { date: { $lt: tomorrow } } }, typeGroup()],
        currentMonth: [{ $match: { date: { $gte: monthStart, $lt: tomorrow } } }, typeGroup()],
        previousMonth: [{ $match: { date: { $gte: previousStart, $lt: previousEnd } } }, typeGroup()],
        currentCategories: [{ $match: { date: { $gte: monthStart, $lt: tomorrow }, type: 'expense' } }, ...categoryGroup()],
        previousCategories: [{ $match: { date: { $gte: previousStart, $lt: previousEnd }, type: 'expense' } }, ...categoryGroup()],
        upcomingExpenses: [{ $match: { date: { $gte: tomorrow, $lt: upcomingEnd }, type: 'expense' } }, ...categoryGroup()],
        history: [{ $match: { date: { $gte: historyStart, $lt: monthStart } } },
          { $group: { _id: { month: { $dateToString: { format: '%Y-%m', date: '$date', timezone: 'UTC' } }, type: '$type' },
            totalPaise: { $sum: '$amountPaise' }, count: { $sum: 1 } } }],
      } },
    ]).option({ maxTimeMS: 10000 }),
  ]);
  if (!user) throw new AppError('Account not found', 404);

  const categoryRows = [...aggregates.currentCategories, ...aggregates.previousCategories, ...aggregates.upcomingExpenses];
  const categoryIds = [...new Set(categoryRows.map(row => row._id).filter(Boolean))];
  const categories = categoryIds.length ? await Category.find({ _id: { $in: categoryIds },
    $or: [{ userId: null }, { userId: owner }] }).select('name slug').lean() : [];
  const data = {
    ...aggregates,
    currentCategories: categoryNames(aggregates.currentCategories, categories),
    previousCategories: categoryNames(aggregates.previousCategories, categories),
    upcomingExpenses: categoryNames(aggregates.upcomingExpenses, categories),
  };
  const metrics = calculateMoneyGuideMetrics(data, now);
  const entitlement = await getResolvedAiEntitlement(user, now);
  const guidance = createRuleBasedGuidance(resolvedRequest.tool, metrics, resolvedRequest);
  return { ...guidance, ...(detectedIntent ? { tool: 'askAi', resolvedTool: detectedIntent.tool,
    intent: detectedIntent.intent, intentLabel: intentLabel(detectedIntent.tool) } : {}),
  generatedAt: metrics.generatedAt, timezone: 'UTC', entitlement, metrics };
}

function intentLabel(tool) {
  return ({ purchaseAssistant: 'Purchase affordability', spendingInsights: 'Recorded spending',
    monthlyReview: 'Money left or monthly review', budgetPlanner: 'Monthly budget',
    savingsPlanner: 'Savings goal' })[tool] || 'Money Guide';
}
