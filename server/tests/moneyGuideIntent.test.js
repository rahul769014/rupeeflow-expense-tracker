import { describe, expect, it } from 'vitest';
import { calculateMoneyGuideMetrics } from '../src/services/moneyGuideCalculations.js';
import { detectMoneyGuideIntent } from '../src/services/moneyGuideIntent.js';
import { createRuleBasedGuidance } from '../src/services/moneyGuideRules.js';

describe('local Money Guide intent and amount detection', () => {
  it('routes the six supported question types without doing financial calculations', () => {
    expect(detectMoneyGuideIntent('Can I afford a phone for ₹1,50,000?')).toMatchObject({
      status: 'recognized', intent: 'purchaseAssistant', tool: 'purchaseAssistant', amountPaise: 15000000,
    });
    expect(detectMoneyGuideIntent('How much did I spend on food this month?')).toMatchObject({
      status: 'recognized', intent: 'spendingInsights', tool: 'spendingInsights',
    });
    expect(detectMoneyGuideIntent('How much money is left this month?')).toMatchObject({
      status: 'recognized', intent: 'monthlyRemaining', tool: 'monthlyReview',
    });
    expect(detectMoneyGuideIntent('Check my monthly budget limit: ₹25,000')).toMatchObject({
      status: 'recognized', intent: 'budgetPlanner', tool: 'budgetPlanner', amountPaise: 2500000,
    });
    expect(detectMoneyGuideIntent('Can I save ₹50,000 in 12 months?')).toMatchObject({
      status: 'recognized', intent: 'savingsPlanner', amountPaise: 5000000, months: 12,
    });
    expect(detectMoneyGuideIntent('Please review my month')).toMatchObject({
      status: 'recognized', intent: 'monthlyReview', tool: 'monthlyReview',
    });
  });

  it('parses common rupee notation and Indian comma grouping into exact paise', () => {
    expect(detectMoneyGuideIntent('Can I buy it for Rs. 1,00,000.50?')).toMatchObject({
      status: 'recognized', amountPaise: 10000050,
    });
    expect(detectMoneyGuideIntent('Set a budget of 1,25,000 rupees')).toMatchObject({
      status: 'recognized', amountPaise: 12500000,
    });
    expect(detectMoneyGuideIntent('Set a budget of INR 1,234,567')).toMatchObject({
      status: 'recognized', amountPaise: 123456700,
    });
  });

  it('asks targeted follow-up questions instead of guessing missing information', () => {
    expect(detectMoneyGuideIntent('Can I afford this phone?')).toMatchObject({ status: 'clarification', reason: 'missing_amount' });
    expect(detectMoneyGuideIntent('Can I save ₹50,000?')).toMatchObject({ status: 'clarification', reason: 'missing_or_invalid_timeline' });
    expect(detectMoneyGuideIntent('Can I save this in 6 months?')).toMatchObject({ status: 'clarification', reason: 'missing_amount' });
    expect(detectMoneyGuideIntent('Can I afford a ₹25,000 phone if rent is ₹20,000?'))
      .toMatchObject({ status: 'clarification', reason: 'ambiguous_amount' });
    expect(detectMoneyGuideIntent('Can I afford a phone or should I save instead?'))
      .toMatchObject({ status: 'clarification', reason: 'ambiguous_intent' });
    expect(detectMoneyGuideIntent('What was my spending last month?'))
      .toMatchObject({ status: 'clarification', reason: 'unsupported_period' });
    expect(detectMoneyGuideIntent('Will I become rich?'))
      .toMatchObject({ status: 'clarification', reason: 'unsupported_question' });
    expect(detectMoneyGuideIntent('Compare a purchase for ₹50,000 with another option'))
      .toMatchObject({ status: 'clarification', reason: 'missing_comparison_amount' });
    expect(detectMoneyGuideIntent('Compare ₹50,000 versus ₹35,000 for a phone'))
      .toMatchObject({ status: 'recognized', tool: 'purchaseAssistant', amountPaise: 5000000, comparisonAmountPaise: 3500000 });
  });

  it('rejects malformed, zero, negative, overly precise and oversized amounts safely', () => {
    for (const question of [
      'Can I afford a product for ₹1,2,000?',
      'Can I afford a product for ₹0?',
      'Can I afford a product for ₹-500?',
      'Can I afford a product for ₹1,000.123?',
      'Can I afford a product for ₹1000000001?',
      'Can I afford a product for ₹30k?',
    ]) expect(detectMoneyGuideIntent(question)).toMatchObject({ status: 'clarification', reason: 'invalid_amount' });
  });

  it('does not treat a month count or percentage as a rupee amount', () => {
    expect(detectMoneyGuideIntent('Can I save 50000 in 6 months?')).toMatchObject({
      status: 'recognized', amountPaise: 5000000, months: 6,
    });
    expect(detectMoneyGuideIntent('How can I lower spending by 20% this month?'))
      .toMatchObject({ status: 'recognized', tool: 'spendingInsights' });
  });

  it('uses existing integer-paise calculations for purchase share, remaining cash and recorded bills', () => {
    const now = new Date('2026-12-15T12:00:00.000Z');
    const totals = [{ _id: 'income', totalPaise: 1000000, count: 1 }, { _id: 'expense', totalPaise: 200000, count: 2 }];
    const metrics = calculateMoneyGuideMetrics({ asOfToday: totals, currentMonth: totals,
      upcomingExpenses: [{ _id: 'bill', totalPaise: 100000, count: 1 }], history: [] }, now);
    const result = createRuleBasedGuidance('purchaseAssistant', metrics, { amountPaise: 350000 });
    const calculation = result.facts.find(item => item.key === 'purchaseCalculation').value;
    expect(calculation).toMatchObject({ purchasePaise: 350000, currentMonthSpentPaise: 200000,
      upcomingExpensesPaise: 100000, availableAfterUpcomingPaise: 700000,
      afterPurchasePaise: 350000, purchaseShareTenthsPercent: 500 });
    expect(result.summary).toContain('50% of the estimated available money');
    expect(result.recommendations.some(item => item.includes('emergency buffer'))).toBe(true);
    expect(result.assumptions).toContain('Emergency savings held outside recorded transactions are not known to RupeeFlow.');
  });

  it('keeps a negative available balance negative and does not calculate a misleading percentage', () => {
    const now = new Date('2026-12-15T12:00:00.000Z');
    const totals = [{ _id: 'income', totalPaise: 0, count: 0 }, { _id: 'expense', totalPaise: 1000, count: 1 }];
    const metrics = calculateMoneyGuideMetrics({ asOfToday: totals, currentMonth: totals, history: [] }, now);
    const result = createRuleBasedGuidance('purchaseAssistant', metrics, { amountPaise: 500 });
    expect(result.facts.find(item => item.key === 'purchaseCalculation').value)
      .toMatchObject({ availableAfterUpcomingPaise: -1000, afterPurchasePaise: -1500, purchaseShareTenthsPercent: null });
  });

  it('compares purchase options from the same backend estimate and identifies the better remaining balance', () => {
    const now = new Date('2026-12-15T12:00:00.000Z');
    const totals = [{ _id: 'income', totalPaise: 1000000, count: 1 }, { _id: 'expense', totalPaise: 200000, count: 2 }];
    const metrics = calculateMoneyGuideMetrics({ asOfToday: totals, currentMonth: totals,
      upcomingExpenses: [{ _id: 'bill', totalPaise: 100000, count: 1 }], history: [] }, now);
    const result = createRuleBasedGuidance('purchaseAssistant', metrics,
      { amountPaise: 350000, comparisonAmountPaise: 200000 });
    expect(result.facts.find(item => item.key === 'purchaseComparison').value)
      .toMatchObject({ primaryAfterPurchasePaise: 350000, alternativeAfterPurchasePaise: 500000,
        differencePaise: 150000, availableAfterUpcomingPaise: 700000 });
    expect(result.summary).toContain('alternative option leaves ₹1500.00 more');
  });
});
