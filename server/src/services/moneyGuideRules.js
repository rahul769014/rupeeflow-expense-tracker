import { paiseToRupeeString } from '../utils/money.js';
import { assessPurchase, planBudget, planSavings, subtractPaise } from './moneyGuideCalculations.js';

const money = value => `₹${paiseToRupeeString(value)}`;
const plain = (tool, title, summary, facts = [], assumptions = [], recommendations = []) => ({ tool, mode: 'rule_based', label: 'Rule-based guidance',
  title, summary, facts, assumptions, recommendations, aiConnected: false });

function percentageTenths(partPaise, wholePaise) {
  if (wholePaise <= 0) return null;
  return Number((BigInt(partPaise) * 1000n + BigInt(wholePaise) / 2n) / BigInt(wholePaise));
}

export function createRuleBasedGuidance(tool, metrics, input = {}) {
  const facts = [
    { key: 'period', kind: 'recorded', value: metrics.period },
    { key: 'recordedThroughToday', kind: 'recorded', value: metrics.recordedThroughToday },
  ];
  if (tool === 'askAi') return plain(tool, 'Ask Money Guide',
    metrics.hasRecordedData
      ? `Based on your recorded activity, this month shows ${money(metrics.currentMonth.incomePaise)} received and ${money(metrics.currentMonth.expensesPaise)} spent. Money left is calculated as income minus expenses: ${money(metrics.currentMonth.remainingPaise)}.`
      : 'There are no active transactions recorded for this period, so I cannot make a personal observation yet. Add a few records, then ask again.',
    facts, ['Your question is not sent to an AI provider or stored.'],
    metrics.hasRecordedData
      ? ['Choose one guidance tool below for a focused calculation. Review your category breakdown before changing your spending plan.']
      : ['Add income and expense records to get guidance based on your own activity.']);

  if (tool === 'spendingInsights') {
    if (!metrics.hasRecordedData) return plain(tool, 'No spending records yet',
      'There are no active transactions recorded for this period. Add transactions to see personal spending insights.', facts, [],
      ['Add expenses as they happen to build a useful monthly view.']);
    const top = metrics.currentCategories[0];
    const changes = metrics.currentCategories.map(category => {
      const previous = metrics.previousCategories.find(item => item.id === category.id)?.totalPaise || 0;
      return { ...category, previousPaise: previous, differencePaise: subtractPaise(category.totalPaise, previous) };
    });
    const topChange = changes[0];
    const habitRecommendation = !topChange || topChange.previousPaise === 0
      ? (top ? `There is no matching previous-period record for ${top.name.toLowerCase()} yet. Check the same category again next month before calling it a trend.`
        : 'Record expenses over time to compare spending patterns.')
      : `Recorded ${top.name.toLowerCase()} spending is ${topChange.differencePaise >= 0 ? 'higher' : 'lower'} by ${money(Math.abs(topChange.differencePaise))} than the same elapsed days last month. Check recent purchases for a one-off before changing a routine.`;
    return plain(tool, 'Spending so far this month', top
      ? `${top.name} is the largest recorded expense category at ${money(top.totalPaise)}. The comparison uses the same elapsed UTC days last month.`
      : 'No expenses are recorded so far this month. Income and remaining money reflect recorded transactions only.',
    [...facts, { key: 'currentMonth', kind: 'recorded', value: metrics.currentMonth },
      { key: 'categoryComparison', kind: 'recorded', value: changes }],
    ['This is a partial-month comparison and does not predict future spending.'],
    top ? [habitRecommendation,
      `Review recent ${top.name.toLowerCase()} purchases. If some were optional, consider a small limit for the rest of this month.`]
      : ['Check the Transactions page for upcoming expenses and review your recorded income.']);
  }

  if (tool === 'budgetPlanner') {
    const result = planBudget(metrics, input.amountPaise);
    const summaries = {
      insufficient_data: 'No expense transactions are recorded for the current month, so a month-end spending estimate is unavailable.',
      over_budget: `Recorded spending of ${money(result.spentPaise)} is already above this monthly limit.`,
      projected_over_budget: `Recorded spending is ${money(result.spentPaise)}. Extending its daily pace projects ${money(result.projectedMonthEndPaise)} by month end.`,
      within_projection: `Recorded spending is ${money(result.spentPaise)}. Its current pace projects ${money(result.projectedMonthEndPaise)} by month end.`,
    };
    const recommendations = {
      insufficient_data: ['Add some expense records before using this estimate.'],
      over_budget: ['Review the remaining planned expenses. If possible, delay optional purchases or choose a lower-cost option.'],
      projected_over_budget: ['Compare the projected month-end amount with your limit. If it is too high, reduce optional spending for the remaining days.'],
      within_projection: ['Check this estimate again later in the month. It follows the spending pace recorded so far.'],
    };
    return plain(tool, 'Monthly budget check', summaries[result.status], [...facts,
      { key: 'budgetLimitPaise', kind: 'user_input', value: input.amountPaise },
      { key: 'budgetEstimate', kind: result.projectedMonthEndPaise === null ? 'unavailable' : 'estimate', value: result }],
    ['The month-end projection extends recorded spending pace over the UTC calendar month; future-dated expenses are listed separately and not added twice.',
      'This plan is not saved as a budget.'], recommendations[result.status]);
  }

  if (tool === 'purchaseAssistant') {
    const result = assessPurchase(metrics, input.amountPaise);
    const comparisonResult = input.comparisonAmountPaise === undefined
      ? null : assessPurchase(metrics, input.comparisonAmountPaise);
    const comparisonDifferencePaise = comparisonResult && result.afterPurchasePaise !== null &&
      comparisonResult.afterPurchasePaise !== null
      ? subtractPaise(comparisonResult.afterPurchasePaise, result.afterPurchasePaise) : null;
    const purchaseShareTenthsPercent = percentageTenths(input.amountPaise, metrics.availableAfterUpcomingPaise);
    const summaries = {
      insufficient_data: 'There is not enough recorded financial activity to estimate whether this purchase fits.',
      outside_recorded_estimate: `This purchase is above the ${money(metrics.availableAfterUpcomingPaise)} estimate remaining after recorded upcoming expenses.${purchaseShareTenthsPercent === null ? '' : ` It is ${purchaseShareTenthsPercent / 10}% of that estimate.`}`,
      uses_all_estimated_available_money: `This purchase would use all ${money(metrics.availableAfterUpcomingPaise)} estimated as available after recorded upcoming expenses (100%).`,
      within_recorded_estimate: `After recorded upcoming expenses, this purchase leaves an estimated ${money(result.afterPurchasePaise)}. It uses ${purchaseShareTenthsPercent / 10}% of the estimated available money.`,
    };
    const purchaseCalculation = { purchasePaise: input.amountPaise,
      availableAfterUpcomingPaise: metrics.availableAfterUpcomingPaise,
      afterPurchasePaise: result.afterPurchasePaise,
      currentMonthSpentPaise: metrics.currentMonth.expensesPaise,
      currentMonthIncomePaise: metrics.currentMonth.incomePaise,
      upcomingExpensesPaise: metrics.upcoming.expensesPaise, purchaseShareTenthsPercent };
    const comparisonSummary = comparisonResult && comparisonDifferencePaise !== null
      ? comparisonDifferencePaise === 0
        ? 'Both options leave the same estimated amount after recorded upcoming expenses.'
        : `The ${comparisonDifferencePaise > 0 ? 'alternative' : 'first'} option leaves ${money(Math.abs(comparisonDifferencePaise))} more after recorded upcoming expenses.`
      : comparisonResult ? 'There is not enough recorded information to compare what may remain after these purchases.' : '';
    const recommendations = {
      insufficient_data: ['Record income and expenses before relying on a purchase estimate.'],
      outside_recorded_estimate: ['Consider waiting, choosing a lower-cost option, or reviewing upcoming bills before deciding.',
        'Keep money aside for emergencies and essential costs before treating the full estimate as spendable.'],
      uses_all_estimated_available_money: ['This would leave no amount in the current estimate after upcoming expenses. Consider delaying it, choosing a lower-cost option, or saving toward it.',
        'Keep a separate emergency buffer for essential costs; RupeeFlow does not know about savings held outside your records.'],
      within_recorded_estimate: ['Check that upcoming bills and essential costs are recorded before deciding.',
        'Consider keeping an emergency buffer. RupeeFlow cannot see savings held outside your records.'],
    };
    const comparisonRecommendation = comparisonResult && comparisonDifferencePaise !== null
      ? comparisonDifferencePaise === 0
        ? 'These options leave the same recorded estimate. Compare what each includes and keep essential bills covered.'
        : `The ${comparisonDifferencePaise > 0 ? 'alternative' : 'first'} option leaves more in the estimate; check essential expenses and your emergency buffer before deciding.`
      : comparisonResult ? 'Add recent income and expense records before relying on this comparison.' : null;
    return plain(tool, 'Purchase check', [summaries[result.status], comparisonSummary].filter(Boolean).join(' '), [...facts,
      { key: 'purchaseCheck', kind: 'estimate', value: result },
      { key: 'purchaseCalculation', kind: 'estimate', value: purchaseCalculation },
      ...(comparisonResult ? [{ key: 'purchaseComparison', kind: 'estimate', value: {
        primaryPurchasePaise: input.amountPaise, alternativePurchasePaise: input.comparisonAmountPaise,
        primaryAfterPurchasePaise: result.afterPurchasePaise,
        alternativeAfterPurchasePaise: comparisonResult.afterPurchasePaise,
        differencePaise: comparisonDifferencePaise,
        availableAfterUpcomingPaise: metrics.availableAfterUpcomingPaise,
      } }] : []),
      { key: 'upcomingExpenses', kind: 'recorded', value: metrics.upcoming }],
    [...metrics.assumptions, 'Emergency savings held outside recorded transactions are not known to RupeeFlow.'],
    [...recommendations[result.status], ...(comparisonRecommendation ? [comparisonRecommendation] : [])]);
  }

  if (tool === 'savingsPlanner') {
    const result = planSavings(metrics, input.amountPaise, input.months);
    const summaries = {
      insufficient_data: () => `Saving ${money(result.targetPaise)} in ${result.months} months requires about ${money(result.requiredMonthlyPaise)} per month. There is not enough recent recorded data to assess that pace.`,
      not_supported_by_recent_records: () => `The target requires about ${money(result.requiredMonthlyPaise)} per month, while recent recorded months show no positive average remainder.`,
      above_recent_recorded_pace: () => `The target requires about ${money(result.requiredMonthlyPaise)} per month, above the recent recorded average of ${money(result.averageMonthlySurplusPaise)}.`,
      within_recent_recorded_pace: () => `The target requires about ${money(result.requiredMonthlyPaise)} per month, within the recent recorded average of ${money(result.averageMonthlySurplusPaise)}.`,
    };
    const recommendations = {
      insufficient_data: ['Record a few full months of income and expenses, or choose a longer timeline to lower the monthly amount.'],
      not_supported_by_recent_records: ['Consider a smaller target or a longer timeline. Recent records do not show a positive average remainder.'],
      above_recent_recorded_pace: ['Try a smaller target or longer timeline. The required monthly amount is above the recent recorded average.'],
      within_recent_recorded_pace: ['Review your essential costs each month before setting this amount aside.'],
    };
    return plain(tool, 'Savings pace check', summaries[result.status](), [...facts,
      { key: 'savingsPlan', kind: 'estimate', value: result }],
    ['Recent average uses the previous three complete UTC calendar months, with months without records counted as zero.', result.assumption],
    recommendations[result.status]);
  }

  if (tool === 'monthlyReview') {
    if (metrics.currentMonth.incomeCount + metrics.currentMonth.expenseCount === 0) return plain(tool, 'No monthly records yet',
      'There are no active transactions recorded for this period. Add transactions for a monthly review.', facts, [],
      ['Add income and expenses as they happen, then review this page again.']);
    return plain(tool, 'Monthly review', `This month to date, recorded income is ${money(metrics.currentMonth.incomePaise)}, recorded expenses are ${money(metrics.currentMonth.expensesPaise)}, and the recorded remainder is ${money(metrics.currentMonth.remainingPaise)}.`,
      [...facts, { key: 'currentMonth', kind: 'recorded', value: metrics.currentMonth },
        { key: 'previousComparable', kind: 'recorded', value: metrics.previousComparable }],
      ['The previous-month comparison uses the same elapsed UTC days and is not a full-month forecast.'],
      metrics.currentMonth.remainingPaise < 0
        ? ['Recorded expenses are higher than income so far. Review categories and make sure upcoming bills are included.']
        : ['Compare this month with the same elapsed days last month. Keep essential and upcoming expenses in mind before deciding what is available.']);
  }
  throw new Error('Unsupported money guide tool');
}


