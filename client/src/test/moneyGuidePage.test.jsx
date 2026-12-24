import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MoneyGuidePage } from '../pages/MoneyGuidePage.jsx';
import { requestMoneyGuide } from '../services/moneyGuideService.js';
import { createAppStore } from '../store/store.js';

vi.mock('../services/moneyGuideService.js', () => ({ requestMoneyGuide: vi.fn() }));

const response = (tool = 'spendingInsights', overrides = {}) => ({
  tool, mode: 'rule_based', title: 'Recorded spending', summary: 'Food spending is ₹1,250.00.',
  recommendations: ['Review recent food purchases and set a small limit if some were optional.'],
  assumptions: ['This is a partial-month comparison.'], aiConnected: false,
  entitlement: { plan: 'free', dailyAiResponseLimit: 2, advancedGuidance: false, quotaConnected: false },
  metrics: { hasRecordedData: true, currentMonth: { incomePaise: 200000, expensesPaise: 125000,
    remainingPaise: 75000, incomeCount: 2, expenseCount: 4 },
    currentCategories: [{ id: 'food', name: 'Food', totalPaise: 125000 }] },
  ...overrides,
});

function renderPage() {
  return render(<Provider store={createAppStore()}><MemoryRouter><MoneyGuidePage /></MemoryRouter></Provider>);
}

beforeEach(() => { vi.clearAllMocks(); requestMoneyGuide.mockResolvedValue(response()); });

describe('AI Money Guide refined UI', () => {
  it('fills suggested questions without submitting and hides drafts in privacy mode', async () => {
    renderPage();
    await screen.findByText('Money Spent');
    const input = screen.getByLabelText('Your money question');
    fireEvent.click(screen.getByRole('button', { name: 'How much money is left this month?' }));
    expect(input).toHaveValue('How much money is left this month?');
    expect(requestMoneyGuide).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Hide amounts' }));
    expect(input).toHaveValue('');
    expect(input).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Get guidance' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Show amounts' }));
    expect(input).toHaveValue('How much money is left this month?');
  });
  it('prioritizes Ask Money Guide, shows a compact snapshot and avoids advertising unavailable AI quotas', async () => {
    renderPage();
    await screen.findByText('Money Spent');
    expect(screen.queryByText('Food spending is ₹1,250.00.')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Ask Money Guide' })).toBeInTheDocument();
    expect(screen.getByLabelText('Your money question')).toBeInTheDocument();
    expect(screen.queryByText(/AI allowance|AI responses per UTC day/i)).not.toBeInTheDocument();
    expect(screen.getByText('Money Left')).toBeInTheDocument();
    expect(screen.getByText('Money Received')).toBeInTheDocument();
    expect(screen.getByText('Money Spent')).toBeInTheDocument();
    expect(requestMoneyGuide).toHaveBeenCalledWith('spendingInsights', {});
  });

  it('runs private local rule guidance and links to the isolated development-only fictional chat', async () => {
    renderPage();
    await screen.findByText('Money Spent');
    fireEvent.change(screen.getByLabelText('Your money question'), { target: { value: 'How can I plan this month?' } });
    requestMoneyGuide.mockResolvedValueOnce(response('askAi', { title: 'Monthly money check',
      summary: 'Your recorded totals are ready.', facts: [{ key: 'currentMonth', value: { incomePaise: 200000, expensesPaise: 125000, remainingPaise: 75000 } }] }));
    fireEvent.click(screen.getByRole('button', { name: 'Get guidance' }));
    expect(await screen.findByText('Your recorded totals are ready.')).toBeInTheDocument();
    expect(screen.getByText(/Calculation:/)).toBeInTheDocument();
    expect(requestMoneyGuide).toHaveBeenLastCalledWith('askAi', { question: 'How can I plan this month?' });

    expect(screen.getByRole('link', { name: 'development chat' })).toHaveAttribute('href', '/internal-chat');
  });

  it('shows safe follow-up prompts for ambiguous questions without losing the monthly snapshot', async () => {
    renderPage();
    await screen.findByText('Money Spent');
    fireEvent.change(screen.getByLabelText('Your money question'), { target: { value: 'Can I afford a phone or save instead?' } });
    requestMoneyGuide.mockResolvedValueOnce(response('askAi', { mode: 'clarification', title: 'Let’s make this clear',
      summary: 'Ask one topic at a time.', reason: 'ambiguous_intent', clarifyingQuestion: 'Ask one topic at a time.', metrics: null }));
    fireEvent.click(screen.getByRole('button', { name: 'Get guidance' }));
    expect(await screen.findByText('Ask one topic at a time.')).toBeInTheDocument();
    expect(screen.getByText('Money Spent')).toBeInTheDocument();
    expect(screen.getByText('A little more information needed')).toBeInTheDocument();
  });

  it('switches among the five focused tools and includes simple calculations and actions', async () => {
    renderPage();
    await screen.findByText('Money Spent');
    fireEvent.click(screen.getByRole('button', { name: /Budget Planner/ }));
    fireEvent.change(screen.getByLabelText('Monthly spending limit (₹)'), { target: { value: '5000' } });
    requestMoneyGuide.mockResolvedValueOnce(response('budgetPlanner', {
      title: 'Monthly budget check', summary: 'Recorded spending is below this limit.',
      facts: [{ key: 'budgetLimitPaise', value: 500000 }, { key: 'budgetEstimate', value: { spentPaise: 125000, remainingPaise: 375000, projectedMonthEndPaise: 400000 } }],
      recommendations: ['Check this estimate later this month.'],
    }));
    fireEvent.click(screen.getByRole('button', { name: 'Get rule-based guidance' }));
    expect(await screen.findByText('Recorded spending is below this limit.')).toBeInTheDocument();
    expect(screen.getByText(/Estimated month-end spending:/)).toBeInTheDocument();
    expect(screen.getByText('Check this estimate later this month.')).toBeInTheDocument();
    expect(requestMoneyGuide).toHaveBeenLastCalledWith('budgetPlanner', { amount: '5000' });

    fireEvent.click(screen.getByRole('button', { name: /Savings Planner/ }));
    expect(screen.getByLabelText('Savings goal (₹)')).toBeInTheDocument();
    expect(screen.getByLabelText('Months to reach your goal')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Purchase Assistant/ }));
    expect(screen.getByLabelText('First purchase price (₹)')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Spending Insights/ }));
    fireEvent.click(screen.getByRole('button', { name: /Monthly Review/ }));
    expect(screen.getByRole('button', { name: /Monthly Review/ })).toHaveAttribute('aria-pressed', 'true');
  });

  it('masks amounts and personalized guidance, and handles no records', async () => {
    renderPage();
    await screen.findByText('Money Spent');
    fireEvent.click(screen.getByRole('button', { name: /Spending Insights/ }));
    requestMoneyGuide.mockResolvedValueOnce(response('spendingInsights'));
    fireEvent.click(screen.getByRole('button', { name: 'Get rule-based guidance' }));
    await screen.findByText('Food spending is ₹1,250.00.');
    fireEvent.click(screen.getByRole('button', { name: 'Hide amounts' }));
    expect(screen.getByText('Guidance details are hidden while privacy mode is on.')).toBeInTheDocument();
    expect(screen.queryByText('Review recent food purchases and set a small limit if some were optional.')).not.toBeInTheDocument();
    expect(screen.getAllByText('••••').length).toBeGreaterThan(0);

    requestMoneyGuide.mockResolvedValueOnce(response('spendingInsights', { metrics: { ...response().metrics,
      hasRecordedData: false, currentMonth: { incomePaise: 0, expensesPaise: 0, remainingPaise: 0, incomeCount: 0, expenseCount: 0 } } }));
    fireEvent.click(screen.getByRole('button', { name: 'Show amounts' }));
    fireEvent.click(screen.getByRole('button', { name: 'Get rule-based guidance' }));
    expect(await screen.findByText(/No active income or expense records this month yet/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Purchase Assistant/ }));
    fireEvent.change(screen.getByLabelText('First purchase price (₹)'), { target: { value: '500' } });
    requestMoneyGuide.mockResolvedValueOnce(response('purchaseAssistant', { title: 'Purchase check',
      summary: 'There is not enough recorded financial activity to estimate this purchase.',
      facts: [{ key: 'purchaseCalculation', value: { purchasePaise: 50000, availableAfterUpcomingPaise: 0,
        afterPurchasePaise: null, currentMonthSpentPaise: 0, upcomingExpensesPaise: 0, purchaseShareTenthsPercent: null } }] }));
    fireEvent.click(screen.getByRole('button', { name: 'Get rule-based guidance' }));
    expect(await screen.findByText(/Not enough recorded information to calculate/)).toBeInTheDocument();
  });

  it('shows loading, retries errors, and displays server-derived membership without promising AI features', async () => {
    let resolveRequest;
    requestMoneyGuide.mockReturnValueOnce(new Promise(resolve => { resolveRequest = resolve; }));
    renderPage();
    expect(screen.getByRole('status')).toHaveTextContent('Loading your monthly snapshot');
    resolveRequest(response('spendingInsights', { entitlement: { plan: 'pro', dailyAiResponseLimit: 5, advancedGuidance: true } }));
    const planCard = await screen.findByRole('region', { name: 'Your Pro plan · Money Guide' });
    await waitFor(() => expect(planCard).toHaveTextContent('Private rule-based guidance'));
    expect(planCard).not.toHaveTextContent(/AI responses|advanced AI/i);

    requestMoneyGuide.mockRejectedValueOnce(new Error('Temporary issue.'));
    fireEvent.click(screen.getByRole('button', { name: /Spending Insights/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Get rule-based guidance' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Temporary issue.');
    requestMoneyGuide.mockResolvedValueOnce(response('spendingInsights'));
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
  });

  it('submits a purchase comparison and displays backend-calculated remaining balances', async () => {
    renderPage();
    await screen.findByText('Money Spent');
    fireEvent.click(screen.getByRole('button', { name: /Purchase Assistant/ }));
    fireEvent.change(screen.getByLabelText('First purchase price (₹)'), { target: { value: '3500' } });
    fireEvent.change(screen.getByLabelText('Alternative purchase price (₹) · optional'), { target: { value: '3500.00' } });
    fireEvent.click(screen.getByRole('button', { name: 'Get rule-based guidance' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Enter two different prices');
    expect(requestMoneyGuide).toHaveBeenCalledTimes(1);
    fireEvent.change(screen.getByLabelText('Alternative purchase price (₹) · optional'), { target: { value: '2000' } });
    requestMoneyGuide.mockResolvedValueOnce(response('purchaseAssistant', { title: 'Purchase check',
      facts: [{ key: 'purchaseCalculation', value: { purchasePaise: 350000, availableAfterUpcomingPaise: 700000,
        afterPurchasePaise: 350000, currentMonthSpentPaise: 200000, upcomingExpensesPaise: 100000, purchaseShareTenthsPercent: 500 } },
      { key: 'purchaseComparison', value: { primaryAfterPurchasePaise: 350000, alternativeAfterPurchasePaise: 500000,
        differencePaise: 150000 } }] }));
    fireEvent.click(screen.getByRole('button', { name: 'Get rule-based guidance' }));
    expect(await screen.findByText('Estimated comparison')).toBeInTheDocument();
    expect(screen.getByText(/more remains with the alternative/)).toBeInTheDocument();
    expect(requestMoneyGuide).toHaveBeenLastCalledWith('purchaseAssistant', { amount: '3500', comparisonAmount: '2000' });
  });
});
