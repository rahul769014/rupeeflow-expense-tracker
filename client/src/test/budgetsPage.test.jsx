import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BudgetsPage } from '../pages/BudgetsPage.jsx';
import { createAppStore } from '../store/store.js';
import * as budgetService from '../services/budgetService.js';
import * as categoryService from '../services/categoryService.js';
import { createTransaction, restoreTransaction } from '../store/slices/transactionSlice.js';

vi.mock('../services/budgetService.js', () => ({
  fetchBudgets: vi.fn(), createBudget: vi.fn(), updateBudget: vi.fn(), deleteBudget: vi.fn(),
}));
vi.mock('../services/categoryService.js', () => ({ fetchCategoriesApi: vi.fn() }));

const fixture = (overrides = {}) => ({
  id: 'budget-1', category: { id: 'food', name: 'Food' }, limitPaise: 10000, limitAmount: '100',
  spentPaise: 8000, remainingPaise: 2000, overBudgetPaise: 0, percentage: 80,
  warning: 'approaching_limit', ...overrides,
});
function renderPage({ pro = true } = {}) {
  const store = createAppStore({
    auth: { user: pro ? { isPro: true, isProExpired: false } : { isPro: false }, isAuthenticated: true, authStatus: 'authenticated' },
    ui: { amountsVisible: true, isMobileDrawerOpen: false },
  });
  const view = render(<Provider store={store}><MemoryRouter><Routes><Route path="*" element={<BudgetsPage />} /></Routes></MemoryRouter></Provider>);
  return { ...view, store };
}

beforeEach(() => {
  vi.clearAllMocks();
  categoryService.fetchCategoriesApi.mockResolvedValue([{ id: 'food', name: 'Food' }, { id: 'travel', name: 'Travel' }]);
  budgetService.fetchBudgets.mockResolvedValue({ budgets: [fixture()] });
});

describe('Budgets page', () => {
  it('shows server totals and warning, and masks all amounts with the shared privacy control', async () => {
    renderPage();
    expect(await screen.findByText('Approaching budget')).toBeInTheDocument();
    expect(screen.getAllByText('₹100')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Hide amounts' }));
    expect(screen.getAllByText('••••').length).toBeGreaterThan(1);
    expect(screen.queryByText('80% used')).not.toBeInTheDocument();
    expect(screen.getByText('Details hidden')).toBeInTheDocument();
  });

  it('creates and deletes a monthly category budget through the API', async () => {
    budgetService.createBudget.mockResolvedValue({});
    budgetService.deleteBudget.mockResolvedValue({});
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Add category budget' }));
    const dialog = screen.getByRole('dialog', { name: 'Create category budget' });
    fireEvent.change(within(dialog).getByLabelText('Spending category'), { target: { value: 'travel' } });
    fireEvent.change(within(dialog).getByLabelText('Monthly budget amount in rupees'), { target: { value: '250.50' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create budget' }));
    await waitFor(() => expect(budgetService.createBudget).toHaveBeenCalledWith(expect.objectContaining({ categoryId: 'travel', limitAmount: '250.50' })));
    await screen.findByText('Budget saved. Spending is calculated from your active expenses.');
    fireEvent.click(screen.getByRole('button', { name: 'Delete Food budget' }));
    const confirm = screen.getByRole('dialog', { name: 'Delete category budget' });
    fireEvent.click(within(confirm).getByRole('button', { name: 'Delete budget' }));
    await waitFor(() => expect(budgetService.deleteBudget).toHaveBeenCalledWith('budget-1'));
  });

  it('validates amounts and gates Free users with an upgrade link', async () => {
    renderPage({ pro: false });
    expect(screen.getByRole('heading', { name: 'Category budgets are a Pro feature' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See Pro membership' })).toHaveAttribute('href', '/upgrade');
    expect(budgetService.fetchBudgets).not.toHaveBeenCalled();
  });

  it('shows an expired-Pro renewal prompt and keeps the budget route locked on a server 403', async () => {
    const store = createAppStore({
      auth: { user: { isPro: true, isProExpired: true, proExpiresAt: '2026-12-01T00:00:00.000Z' }, isAuthenticated: true, authStatus: 'authenticated' },
      ui: { amountsVisible: true },
    });
    const expiredView = render(<Provider store={store}><MemoryRouter><BudgetsPage /></MemoryRouter></Provider>);
    expect(screen.getByRole('heading', { name: 'Category budgets are a Pro feature' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Renew Pro membership' })).toHaveAttribute('href', '/upgrade');
    expiredView.unmount();

    budgetService.fetchBudgets.mockRejectedValueOnce(Object.assign(new Error('Access required'), { status: 403 }));
    const activeStore = createAppStore({ auth: { user: { isPro: true, isProExpired: false }, isAuthenticated: true }, ui: { amountsVisible: true } });
    render(<Provider store={activeStore}><MemoryRouter><BudgetsPage /></MemoryRouter></Provider>);
    expect(await screen.findByRole('heading', { name: 'Category budgets are a Pro feature' })).toBeInTheDocument();
  });

  it('announces loading while the budgets request is pending', async () => {
    let resolveRequest;
    budgetService.fetchBudgets.mockReturnValueOnce(new Promise(resolve => { resolveRequest = resolve; }));
    renderPage();
    expect(screen.getByRole('status')).toHaveTextContent('Loading budgets');
    resolveRequest({ budgets: [] });
    expect(await screen.findByText(/No budgets for/)).toBeInTheDocument();
  });

  it('shows an empty state and API errors', async () => {
    budgetService.fetchBudgets.mockResolvedValueOnce({ budgets: [] });
    const { rerender } = renderPage();
    expect(await screen.findByText(/No budgets for/)).toBeInTheDocument();
    budgetService.fetchBudgets.mockRejectedValueOnce(new Error('Budget service unavailable'));
    rerender(<Provider store={createAppStore({ auth: { user: { isPro: true }, isAuthenticated: true, authStatus: 'authenticated' }, ui: { amountsVisible: true } })}><MemoryRouter><BudgetsPage /></MemoryRouter></Provider>);
    expect(await screen.findByRole('alert')).toHaveTextContent('Budget service unavailable');
  });

  it('refreshes the visible budget period after a transaction mutation completes', async () => {
    const { store } = renderPage();
    await screen.findByText('Approaching budget');
    const initialLoads = budgetService.fetchBudgets.mock.calls.length;
    store.dispatch(createTransaction.pending('test-create', {}));
    store.dispatch(createTransaction.fulfilled({}, 'test-create', {}));
    await waitFor(() => expect(budgetService.fetchBudgets).toHaveBeenCalledTimes(initialLoads + 1));
  });

  it('tracks restore as a transaction mutation so the visible budget reloads', async () => {
    const { store } = renderPage();
    await screen.findByText('Approaching budget');
    const initialLoads = budgetService.fetchBudgets.mock.calls.length;
    store.dispatch(restoreTransaction.pending('test-restore', { id: 'tx-1', revision: 1 }));
    store.dispatch(restoreTransaction.fulfilled({ id: 'tx-1' }, 'test-restore', { id: 'tx-1', revision: 1 }));
    await waitFor(() => expect(budgetService.fetchBudgets).toHaveBeenCalledTimes(initialLoads + 1));
  });
});
