import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DashboardPage } from '../pages/DashboardPage.jsx';
import { createAppStore } from '../store/store.js';
import dashboardReducer, { fetchDashboardData, setDashboardMonth } from '../store/slices/dashboardSlice.js';
import { forceSessionExpired } from '../store/slices/authSlice.js';
import { setAmountsVisible } from '../store/slices/uiSlice.js';
import { getCurrentYearMonth } from '../utils/formatDate.js';

function response(data) {
  return new Response(JSON.stringify({ success: true, data }), { status: 200, headers: { 'Content-Type': 'application/json' } });
}
function summary(month, incomePaise = 123450, expensesPaise = 234560) {
  return {
    monthlySummary: { month, incomePaise, expensesPaise, netPaise: incomePaise - expensesPaise },
    overall: { totalIncomePaise: 9999999, totalExpensesPaise: 1111111, availableBalancePaise: 8888888 },
    monthlyCashFlow: [{ month, label: 'Nov', incomePaise, expensesPaise }],
    categoryExpenseBreakdown: [{ categoryId: 'food', name: 'Food', slug: 'food-and-dining', totalPaise: expensesPaise, percentage: 67.3, transactionCount: 1 }],
    recentTransactions: [{ id: 'tx1', title: 'Lunch ₹2345.60', type: 'expense', amountPaise: expensesPaise,
      date: '2026-11-12T00:00:00Z', category: { id: 'food', name: 'Food', slug: 'food-and-dining' } }],
  };
}
function mount() {
  const store = createAppStore();
  render(<Provider store={store}><MemoryRouter><DashboardPage /></MemoryRouter></Provider>);
  return store;
}
function mockApi() {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async url => {
    const parsed = new URL(String(url), 'http://localhost');
    if (parsed.pathname.endsWith('/categories')) return response({ categories: [] });
    if (parsed.pathname.endsWith('/dashboard/summary')) {
      const month = parsed.searchParams.get('month');
      return response(month === '2025-02' ? summary(month, 10000, 25050) : summary(month));
    }
    throw Error('Unexpected request');
  });
}

afterEach(() => vi.restoreAllMocks());

describe('Home financial privacy', () => {
  it('keeps the moved month controls grouped, operable and separate from the greeting row', async () => {
    mockApi();
    mount();
    await screen.findByRole('heading', { name: 'Money Left' });

    const greeting = screen.getByRole('region', { name: 'Greeting and month controls' });
    const greetingHeading = within(greeting).getByRole('heading', { name: /^Hi,/ });
    const privacyButton = within(greeting).getByRole('button', { name: 'Hide amounts' });
    const monthGroup = within(greeting).getByRole('group', { name: 'Month selection' });
    expect(greetingHeading.compareDocumentPosition(monthGroup) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const monthDropdown = within(monthGroup).getByLabelText('Dashboard month');
    const yearDropdown = within(monthGroup).getByLabelText('Dashboard year');
    const reset = within(monthGroup).getByRole('button', { name: 'Reset to current month' });
    expect(monthDropdown.tagName).toBe('SELECT');
    expect(yearDropdown.tagName).toBe('SELECT');
    expect(reset).toBeDisabled();

    fireEvent.change(monthDropdown, { target: { value: '03' } });
    fireEvent.change(yearDropdown, { target: { value: '2024' } });
    expect(monthDropdown).toHaveValue('03');
    expect(yearDropdown).toHaveValue('2024');
    expect(reset).toBeEnabled();
    fireEvent.click(reset);
    expect(monthDropdown).toHaveValue(getCurrentYearMonth().slice(5));
    expect(yearDropdown).toHaveValue(getCurrentYearMonth().slice(0, 4));
    expect(reset).toBeDisabled();
    expect(within(monthGroup).queryByText('Choose month using lists')).not.toBeInTheDocument();
    fireEvent.click(privacyButton);
    expect(within(greeting).getByRole('button', { name: 'Show amounts' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('uses selected-month paise, including negative balances, and changes months', async () => {
    const fetchMock = mockApi();
    mount();
    await screen.findByText('-₹1,111.10');
    expect(screen.getByText('₹1,234.50')).toBeInTheDocument();
    expect(screen.getAllByText('₹2,345.60', { selector: 'span' })[0]).toBeInTheDocument();
    expect(screen.queryByText('₹88,888.88')).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Dashboard year'), { target: { value: '2025' } });
    fireEvent.change(screen.getByLabelText('Dashboard month'), { target: { value: '02' } });
    await screen.findByText('-₹150.50');
    expect(screen.getAllByText('₹100').length).toBeGreaterThanOrEqual(1);
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('month=2025-02'))).toBe(true);
  });

  it('removes amounts, chart geometry, percentages and transaction titles from the DOM when hidden', async () => {
    mockApi();
    const store = mount();
    await screen.findByText('Lunch ₹2345.60');
    fireEvent.click(screen.getByRole('button', { name: 'Hide amounts' }));
    expect(screen.getByRole('button', { name: 'Show amounts' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getAllByText('Chart hidden')).toHaveLength(2);
    expect(document.body.innerHTML).not.toMatch(/₹|67\.3%|stroke-dasharray|Lunch/);
    expect(screen.getAllByText('Amount hidden').length).toBeGreaterThanOrEqual(4);
    expect(store.getState().ui.amountsVisible).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Show amounts' }));
    expect(await screen.findByText('Lunch ₹2345.60')).toBeInTheDocument();
  });

  it('asks before revealing a hidden transaction for editing', async () => {
    mockApi();
    const store = mount();
    await screen.findByText('Lunch ₹2345.60');
    fireEvent.click(screen.getByRole('button', { name: 'Hide amounts' }));
    fireEvent.click(screen.getByRole('button', { name: /correct transaction expense transaction/i }));
    const dialog = screen.getByRole('dialog', { name: 'Show transaction details?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(store.getState().ui.amountsVisible).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: /correct transaction expense transaction/i }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Show amounts and continue' }));
    expect(store.getState().ui.amountsVisible).toBe(true);
    expect(store.getState().ui.transactionModal).toMatchObject({ isOpen: true, mode: 'edit' });
  });

  it('shows accessible errors and retries without displaying stale data', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async url => {
      const path = String(url);
      if (path.includes('/categories')) return response({ categories: [] });
      return new Response(JSON.stringify({ success: false, message: 'Summary unavailable' }), { status: 500 });
    });
    mount();
    expect(await screen.findByRole('alert')).toHaveTextContent('Summary unavailable');
    expect(screen.queryByText('Money Left')).not.toBeInTheDocument();
    fetchMock.mockImplementation(async url => {
      const parsed = new URL(String(url), 'http://localhost');
      return parsed.pathname.endsWith('/categories') ? response({ categories: [] }) : response(summary(parsed.searchParams.get('month'), 0, 0));
    });
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('heading', { name: 'Money Left' })).toBeInTheDocument();
    expect(screen.getAllByText('₹0').length).toBeGreaterThanOrEqual(3);
  });

  it('reports an unexpected response month instead of showing stale totals', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async url => {
      const parsed = new URL(String(url), 'http://localhost');
      return parsed.pathname.endsWith('/categories') ? response({ categories: [] }) : response(summary('1999-01'));
    });
    mount();
    expect(await screen.findByRole('alert')).toHaveTextContent('did not match the selected month');
    expect(screen.queryByText('Money Left')).not.toBeInTheDocument();
  });
  it('ignores responses from older months and resets visibility on session expiry', () => {
    let state = dashboardReducer(undefined, { type: 'init' });
    state = dashboardReducer(state, setDashboardMonth('2025-01'));
    state = dashboardReducer(state, fetchDashboardData.pending('old', { month: '2025-01' }));
    state = dashboardReducer(state, setDashboardMonth('2025-02'));
    state = dashboardReducer(state, fetchDashboardData.pending('new', { month: '2025-02' }));
    state = dashboardReducer(state, fetchDashboardData.fulfilled(summary('2025-02'), 'new', { month: '2025-02' }));
    state = dashboardReducer(state, fetchDashboardData.fulfilled(summary('2025-01'), 'old', { month: '2025-01' }));
    state = dashboardReducer(state, fetchDashboardData.rejected(Error('late'), 'old', { month: '2025-01' }));
    expect(state.monthlySummary.month).toBe('2025-02');
    expect(state.error).toBeNull();
    const store = createAppStore();
    store.dispatch(setAmountsVisible(false));
    store.dispatch(forceSessionExpired());
    expect(store.getState().ui.amountsVisible).toBe(true);
  });
});


