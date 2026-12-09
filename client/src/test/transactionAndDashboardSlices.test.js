import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearCachedCsrfToken } from '../services/apiClient.js';
import { forceSessionExpired, logoutUser } from '../store/slices/authSlice.js';
import { fetchDashboardData, setDashboardMonth } from '../store/slices/dashboardSlice.js';
import {
  clearTransactionMutationError,
  createTransaction,
  DEFAULT_TRANSACTION_FILTERS,
  deleteTransaction,
  fetchTransactions,
  resetTransactionFilters,
  setTransactionFilters,
  updateTransaction,
} from '../store/slices/transactionSlice.js';
import { createAppStore } from '../store/store.js';

function createJsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const SAMPLE_DASHBOARD = {
  overall: {
    totalIncomePaise: 5000000,
    totalIncome: 50000,
    totalExpensesPaise: 1200000,
    totalExpenses: 12000,
    availableBalancePaise: 3800000,
    availableBalance: 38000,
  },
  monthlySummary: {
    month: '2026-12',
    incomePaise: 5000000,
    income: 50000,
    expensesPaise: 1200000,
    expenses: 12000,
    netPaise: 3800000,
    net: 38000,
    previousMonth: { month: '2026-11', incomePaise: 0, income: 0, expensesPaise: 0, expenses: 0 },
    incomeChangePercent: null,
    expenseChangePercent: null,
  },
  monthlyCashFlow: [],
  categoryExpenseBreakdown: [],
  recentTransactions: [],
};

const SAMPLE_TRANSACTIONS_PAYLOAD = {
  transactions: [
    {
      id: 'tx-10',
      type: 'expense',
      title: 'Groceries',
      amountPaise: 120000,
      amount: 1200,
      category: { id: 'cat-1', name: 'Food & Dining', slug: 'food-and-dining', type: 'expense' },
      date: '2026-12-09T00:00:00.000Z',
      paymentMethod: 'Digital / UPI',
      note: '',
    },
  ],
  pagination: {
    page: 2,
    limit: 10,
    totalItems: 11,
    totalPages: 2,
    hasNextPage: false,
    hasPrevPage: true,
  },
  summary: {
    filteredCount: 11,
    totalInflowPaise: 5000000,
    totalInflow: 50000,
    totalOutflowPaise: 1200000,
    totalOutflow: 12000,
    netPaise: 3800000,
    net: 38000,
  },
};

describe('transactionSlice & dashboardSlice reducers and thunks', () => {
  beforeEach(() => {
    clearCachedCsrfToken();
    document.cookie = 'csrfToken=slice-csrf-token; path=/';
    vi.restoreAllMocks();
  });

  it('manages transaction filter pagination reset and filter reset reducers', () => {
    const store = createAppStore();

    store.dispatch(setTransactionFilters({ page: 3 }));
    expect(store.getState().transactions.filters.page).toBe(3);

    // Changing any filter criterion resets page back to 1
    store.dispatch(setTransactionFilters({ type: 'expense', search: 'rent' }));
    expect(store.getState().transactions.filters).toMatchObject({
      type: 'expense',
      search: 'rent',
      page: 1,
    });

    store.dispatch(resetTransactionFilters());
    expect(store.getState().transactions.filters).toEqual(DEFAULT_TRANSACTION_FILTERS);
  });

  it('fetches, creates, updates, and deletes transactions while syncing dashboardSlice', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
      const target = String(url);
      if (target.includes('/dashboard/summary')) {
        return createJsonResponse({ success: true, data: SAMPLE_DASHBOARD });
      }
      if (target.endsWith('/transactions') && init?.method === 'POST') {
        return createJsonResponse(
          { success: true, data: { transaction: SAMPLE_TRANSACTIONS_PAYLOAD.transactions[0] } },
          201
        );
      }
      if (target.endsWith('/transactions/tx-10') && init?.method === 'PATCH') {
        return createJsonResponse({
          success: true,
          data: {
            transaction: { ...SAMPLE_TRANSACTIONS_PAYLOAD.transactions[0], title: 'Updated Groceries' },
          },
        });
      }
      if (target.endsWith('/transactions/tx-10') && init?.method === 'DELETE') {
        return createJsonResponse({ success: true, data: { deletedId: 'tx-10' } });
      }
      if (target.includes('/transactions')) {
        return createJsonResponse({ success: true, data: SAMPLE_TRANSACTIONS_PAYLOAD });
      }
      return createJsonResponse({ success: false, message: 'Unexpected request' }, 404);
    });

    const store = createAppStore();

    // Fetch transactions on page 2
    store.dispatch(setTransactionFilters({ page: 2 }));
    await store.dispatch(fetchTransactions());
    expect(store.getState().transactions.hasLoaded).toBe(true);
    expect(store.getState().transactions.items).toHaveLength(1);
    expect(store.getState().transactions.pagination.page).toBe(2);

    // Create syncs dashboard + transactions
    await store.dispatch(
      createTransaction({
        type: 'expense',
        amount: '1200',
        categoryId: 'cat-1',
        date: '2026-12-09',
      })
    );
    expect(store.getState().dashboard.loaded).toBe(true);
    expect(store.getState().dashboard.overall.availableBalancePaise).toBe(3800000);

    // Update succeeds without error
    await store.dispatch(updateTransaction({ id: 'tx-10', updates: { title: 'Updated Groceries' } }));
    expect(store.getState().transactions.mutating).toBe(false);

    // Deleting the sole remaining item on page 2 steps page back to 1 before refetching
    await store.dispatch(deleteTransaction('tx-10'));
    expect(store.getState().transactions.filters.page).toBe(1);
    expect(fetchMock).toHaveBeenCalled();
  });

  it('captures rejected thunk errors and clears state on logout or session expiry', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
      const target = String(url);
      if (target.includes('/dashboard/summary')) {
        return createJsonResponse({ success: false, message: 'Dashboard unavailable' }, 500);
      }
      if (target.endsWith('/transactions') && init?.method === 'POST') {
        return createJsonResponse(
          {
            success: false,
            message: 'Validation failed',
            errors: [{ field: 'amount', message: 'Amount must be greater than 0' }],
          },
          400
        );
      }
      if (target.includes('/auth/logout') && init?.method === 'POST') {
        return createJsonResponse({ success: true, message: 'Logged out' });
      }
      return createJsonResponse({ success: false, message: 'Load error' }, 500);
    });

    const store = createAppStore();

    store.dispatch(setDashboardMonth('2026-12'));
    expect(store.getState().dashboard.selectedMonth).toBe('2026-12');

    await store.dispatch(fetchDashboardData({ month: '2026-12' }));
    expect(store.getState().dashboard.error).toBe('Dashboard unavailable');

    await store.dispatch(
      createTransaction({ type: 'expense', amount: '0', categoryId: 'cat-1', date: '2026-12-09' })
    );
    expect(store.getState().transactions.mutationError).toBe('Validation failed');
    expect(store.getState().transactions.mutationFieldErrors).toEqual([
      { field: 'amount', message: 'Amount must be greater than 0' },
    ]);

    store.dispatch(clearTransactionMutationError());
    expect(store.getState().transactions.mutationError).toBeNull();

    store.dispatch(forceSessionExpired());
    expect(store.getState().dashboard.selectedMonth).toBe('');
    expect(store.getState().dashboard.error).toBeNull();

    store.dispatch(setTransactionFilters({ type: 'income', search: 'salary' }));
    await store.dispatch(logoutUser());
    expect(store.getState().transactions.filters).toEqual(DEFAULT_TRANSACTION_FILTERS);
  });
});
