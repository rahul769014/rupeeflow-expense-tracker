import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { routeConfig } from '../router/router.jsx';
import { clearCachedCsrfToken } from '../services/apiClient.js';
import { createAppStore } from '../store/store.js';

const MOCK_CATEGORIES = [
  { id: 'cat-sal', name: 'Salary', slug: 'salary', type: 'income', isDefault: true },
  {
    id: 'cat-food',
    name: 'Food & Dining',
    slug: 'food-and-dining',
    type: 'expense',
    isDefault: true,
  },
  {
    id: 'cat-rent',
    name: 'Housing/Rent',
    slug: 'housing-rent',
    type: 'expense',
    isDefault: true,
  },
];

const MOCK_DASHBOARD = {
  overall: {
    totalIncomePaise: 6500000,
    totalIncome: 65000,
    totalExpensesPaise: 1574000,
    totalExpenses: 15740,
    availableBalancePaise: 4926000,
    availableBalance: 49260,
  },
  monthlySummary: {
    month: '2026-10',
    incomePaise: 6500000,
    income: 65000,
    expensesPaise: 1574000,
    expenses: 15740,
    netPaise: 4926000,
    net: 49260,
    previousMonth: {
      month: '2026-09',
      incomePaise: 5780000,
      income: 57800,
      expensesPaise: 1640000,
      expenses: 16400,
    },
    incomeChangePercent: 12.46,
    expenseChangePercent: -4.02,
  },
  monthlyCashFlow: [
    {
      month: '2026-09',
      label: 'Sep',
      incomePaise: 5780000,
      income: 57800,
      expensesPaise: 1640000,
      expenses: 16400,
    },
    {
      month: '2026-10',
      label: 'Oct',
      incomePaise: 6500000,
      income: 65000,
      expensesPaise: 1574000,
      expenses: 15740,
    },
  ],
  categoryExpenseBreakdown: [
    {
      categoryId: 'cat-rent',
      name: 'Housing/Rent',
      slug: 'housing-rent',
      totalPaise: 1450000,
      total: 14500,
      percentage: 92.12,
      transactionCount: 1,
    },
    {
      categoryId: 'cat-food',
      name: 'Food & Dining',
      slug: 'food-and-dining',
      totalPaise: 124000,
      total: 1240,
      percentage: 7.88,
      transactionCount: 1,
    },
  ],
  recentTransactions: [
    {
      id: 'tx-1',
      type: 'expense',
      title: 'Swiggy Instamart Groceries',
      amountPaise: 124000,
      amount: 1240,
      category: {
        id: 'cat-food',
        name: 'Food & Dining',
        slug: 'food-and-dining',
        type: 'expense',
      },
      date: '2026-10-14T00:00:00.000Z',
      paymentMethod: 'Digital / UPI',
      note: 'Weekly groceries',
    },
  ],
};

const MOCK_TRANSACTIONS_RESPONSE = {
  transactions: [
    {
      id: 'tx-1',
      type: 'expense',
      title: 'Swiggy Instamart Groceries',
      amountPaise: 124000,
      amount: 1240,
      category: {
        id: 'cat-food',
        name: 'Food & Dining',
        slug: 'food-and-dining',
        type: 'expense',
      },
      date: '2026-10-14T00:00:00.000Z',
      paymentMethod: 'Digital / UPI',
      note: 'Weekly groceries',
      createdAt: '2026-10-14T10:00:00.000Z',
      updatedAt: '2026-10-14T10:00:00.000Z',
    },
    {
      id: 'tx-2',
      type: 'income',
      title: 'Monthly Salary',
      amountPaise: 6500000,
      amount: 65000,
      category: {
        id: 'cat-sal',
        name: 'Salary',
        slug: 'salary',
        type: 'income',
      },
      date: '2026-10-01T00:00:00.000Z',
      paymentMethod: 'Digital / UPI',
      note: '',
      createdAt: '2026-10-01T09:00:00.000Z',
      updatedAt: '2026-10-01T09:00:00.000Z',
    },
  ],
  pagination: {
    page: 1,
    limit: 10,
    totalItems: 2,
    totalPages: 1,
    hasNextPage: false,
    hasPrevPage: false,
  },
  summary: {
    filteredCount: 2,
    totalInflowPaise: 6500000,
    totalInflow: 65000,
    totalOutflowPaise: 124000,
    totalOutflow: 1240,
    netPaise: 6376000,
    net: 63760,
  },
};

function createJsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function renderAuthenticatedApp(initialPath = '/dashboard') {
  const store = createAppStore({
    auth: {
      user: { id: 'u1', name: 'Arjun Mehta', email: 'arjun@example.com' },
      isAuthenticated: true,
      authStatus: 'authenticated',
      loading: false,
      profileLoading: false,
      passwordLoading: false,
      error: null,
      fieldErrors: [],
      sessionExpiredMessage: null,
    },
  });

  const router = createMemoryRouter(routeConfig, { initialEntries: [initialPath] });

  return {
    store,
    router,
    ...render(
      <Provider store={store}>
        <RouterProvider router={router} />
      </Provider>
    ),
  };
}

describe('Dashboard, Transactions Page & CRUD Modals', () => {
  it('validates text date filters and clears them', async () => {
    vi.restoreAllMocks();
    document.cookie = 'csrfToken=test-csrf-token; path=/';
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async url => {
      if (String(url).includes('/categories')) return createJsonResponse({ success: true, data: { categories: MOCK_CATEGORIES } });
      return createJsonResponse({ success: true, data: MOCK_TRANSACTIONS_RESPONSE });
    });
    renderAuthenticatedApp('/transactions');
    await screen.findByText('Swiggy Instamart Groceries');
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
    fireEvent.click(screen.getByText('Enter dates as text'));
    fireEvent.change(screen.getByLabelText('Start date text'), { target: { value: '2026-02-30' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply dates' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Use valid YYYY-MM-DD');
    fireEvent.change(screen.getByLabelText('Start date text'), { target: { value: '2026-02-20' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply dates' }));
    await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => String(url).includes('startDate=2026-02-20'))).toBe(true));
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument();
  });
  it('restores an owned entry from Recently Deleted', async () => {
    vi.restoreAllMocks();
    document.cookie = 'csrfToken=test-csrf-token; path=/';
    let deleted = true;
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
      const path = String(url);
      if (path.includes('/categories')) return createJsonResponse({ success: true, data: { categories: MOCK_CATEGORIES } });
      if (path.includes('/restore') && init?.method === 'POST') {
        deleted = false;
        return createJsonResponse({ success: true, data: { transaction: MOCK_TRANSACTIONS_RESPONSE.transactions[0] } });
      }
      if (path.includes('/recently-deleted')) return createJsonResponse({ success: true, data: {
        transactions: deleted ? [{ ...MOCK_TRANSACTIONS_RESPONSE.transactions[0], deletedAt: '2026-10-20T00:00:00Z', revision: 2 }] : [],
        pagination: { page: 1, totalPages: 1 },
      } });
      if (path.includes('/dashboard/summary')) return createJsonResponse({ success: true, data: MOCK_DASHBOARD });
      return createJsonResponse({ success: true, data: MOCK_TRANSACTIONS_RESPONSE });
    });
    renderAuthenticatedApp('/transactions');
    fireEvent.click(await screen.findByRole('button', { name: 'Recently Deleted' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Restore', exact: true }));
    expect(await screen.findByText('No recently deleted transactions.')).toBeInTheDocument();
    const call = fetchMock.mock.calls.find(([url, init]) => String(url).includes('/restore') && init?.method === 'POST');
    expect(JSON.parse(call[1].body)).toEqual({ revision: 2 });
    expect(call[1].headers['X-CSRF-Token']).toBe('test-csrf-token');
  });
  it('masks ledger details and requires an explicit reveal before viewing', async () => {
    vi.restoreAllMocks();
    document.cookie = 'csrfToken=test-csrf-token; path=/';
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      if (String(url).includes('/categories')) return createJsonResponse({ success: true, data: { categories: MOCK_CATEGORIES } });
      return createJsonResponse({ success: true, data: MOCK_TRANSACTIONS_RESPONSE });
    });
    renderAuthenticatedApp('/transactions');
    await screen.findByText('Swiggy Instamart Groceries');
    fireEvent.click(screen.getByRole('button', { name: 'Hide amounts' }));
    await screen.findAllByRole('button', { name: /view transaction on/i });
    expect(screen.queryByText('Swiggy Instamart Groceries')).not.toBeInTheDocument();
    expect(screen.queryByText('+₹65,000')).not.toBeInTheDocument();
    expect(screen.queryByRole('searchbox', { name: 'Search transactions' })).not.toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: /view transaction on/i })[0]);
    expect(await screen.findByRole('dialog', { name: 'Show transaction details?' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show amounts and continue' }));
    expect(await screen.findByRole('dialog', { name: 'Transaction Details' })).toBeInTheDocument();
  });

  it('uses server pagination and sorting and resets the page when filters change', async () => {
    vi.restoreAllMocks();
    document.cookie = 'csrfToken=test-csrf-token; path=/';
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      if (String(url).includes('/categories')) return createJsonResponse({ success: true, data: { categories: MOCK_CATEGORIES } });
      const params = new URL(String(url), 'http://localhost').searchParams;
      const page = Number(params.get('page') || 1);
      return createJsonResponse({ success: true, data: { ...MOCK_TRANSACTIONS_RESPONSE,
        pagination: { page, limit: 10, totalItems: 11, totalPages: 2, hasNextPage: page === 1, hasPrevPage: page === 2 } } });
    });
    renderAuthenticatedApp('/transactions');
    await screen.findByText('Swiggy Instamart Groceries');
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByText('2 / 2');
    fireEvent.change(screen.getByRole('combobox', { name: 'Sort transactions' }), { target: { value: 'amountPaise:asc' } });
    await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => {
      const params = new URL(String(url), 'http://localhost').searchParams;
      return params.get('page') === '1' && params.get('sortBy') === 'amountPaise' && params.get('sortOrder') === 'asc';
    })).toBe(true));
  });
  beforeEach(() => {
    clearCachedCsrfToken();
    document.cookie = 'csrfToken=test-csrf-token; path=/';
    vi.restoreAllMocks();
  });

  it('renders live Dashboard KPIs, Monthly Cash Flow, Category Breakdown, and Recent Transactions', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      if (String(url).includes('/categories')) {
        return createJsonResponse({ success: true, data: { categories: MOCK_CATEGORIES } });
      }
      if (String(url).includes('/dashboard/summary')) {
        const month = new URL(String(url), 'http://localhost').searchParams.get('month');
        return createJsonResponse({ success: true, data: { ...MOCK_DASHBOARD, monthlySummary: { ...MOCK_DASHBOARD.monthlySummary, month } } });
      }
      return createJsonResponse({ success: false, message: 'Unexpected call' }, 404);
    });

    renderAuthenticatedApp('/dashboard');

    expect(await screen.findByText('Hi, Arjun')).toBeInTheDocument();
    expect(screen.getByText('₹49,260')).toBeInTheDocument();
    expect(screen.getByText('₹65,000')).toBeInTheDocument();
    expect(screen.getAllByText('₹15,740').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole('heading', { name: 'Money Left' })).toBeInTheDocument();
    expect(screen.getByText('Monthly Cash Flow')).toBeInTheDocument();
    expect(screen.getByText('Spending by Category')).toBeInTheDocument();
    expect(screen.getByText(/Home totals include active transactions dated anywhere in the selected UTC month/)).toBeInTheDocument();
    expect(screen.getAllByText('Housing/Rent').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Swiggy Instamart Groceries')).toBeInTheDocument();
    expect(screen.queryByText(/latest budgets/i)).not.toBeInTheDocument();
  });

  it('opens Add Income modal from header, creates transaction with exact decimal string, and refreshes dashboard', async () => {
    let dashboardCalls = 0;
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
      const target = String(url);
      if (target.includes('/categories')) {
        return createJsonResponse({ success: true, data: { categories: MOCK_CATEGORIES } });
      }
      if (target.includes('/dashboard/summary')) {
        dashboardCalls += 1;
        const month = new URL(String(url), 'http://localhost').searchParams.get('month');
        return createJsonResponse({ success: true, data: { ...MOCK_DASHBOARD, monthlySummary: { ...MOCK_DASHBOARD.monthlySummary, month } } });
      }
      if (target.endsWith('/transactions') && init?.method === 'POST') {
        return createJsonResponse(
          {
            success: true,
            message: 'Transaction saved successfully',
            data: {
              transaction: {
                id: 'tx-new',
                type: 'income',
                title: 'Bonus',
                amountPaise: 500050,
                amount: 5000.5,
                category: MOCK_CATEGORIES[0],
                date: '2026-10-15T00:00:00.000Z',
                paymentMethod: 'Digital / UPI',
                note: '',
              },
            },
          },
          201
        );
      }
      return createJsonResponse({ success: false, message: 'Unexpected call' }, 404);
    });

    renderAuthenticatedApp('/dashboard');
    await screen.findByText('Hi, Arjun');

    fireEvent.click(screen.getByRole('button', { name: /add income/i }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();

    const incomeRadio = screen.getByRole('button', { name: 'Income', pressed: true });
    expect(incomeRadio).toHaveAttribute('aria-pressed', 'true');

    fireEvent.change(screen.getByLabelText(/title/i), { target: { value: 'Bonus' } });
    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '5000.50' } });
    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'cat-sal' } });
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2026-10-15' } });

    fireEvent.click(screen.getByRole('button', { name: /save (income|expense)/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    const postCall = fetchMock.mock.calls.find(
      ([url, init]) => String(url).endsWith('/transactions') && init?.method === 'POST'
    );
    expect(postCall).toBeDefined();
    expect(postCall[1].headers['X-CSRF-Token']).toBe('test-csrf-token');
    expect(JSON.parse(postCall[1].body)).toMatchObject({
      type: 'income',
      title: 'Bonus',
      amount: '5000.50',
      categoryId: 'cat-sal',
      date: '2026-10-15',
    });
    expect(dashboardCalls).toBeGreaterThanOrEqual(2);
  });

  it('supports filtering, detail view, edit modal, and confirmed deletion on TransactionsPage', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
      const target = String(url);
      if (target.includes('/categories')) {
        return createJsonResponse({ success: true, data: { categories: MOCK_CATEGORIES } });
      }
      if (target.includes('/dashboard/summary')) {
        const month = new URL(String(url), 'http://localhost').searchParams.get('month');
        return createJsonResponse({ success: true, data: { ...MOCK_DASHBOARD, monthlySummary: { ...MOCK_DASHBOARD.monthlySummary, month } } });
      }
      if (target.includes('/transactions/tx-1') && (!init?.method || init.method === 'GET')) {
        return createJsonResponse({
          success: true,
          data: { transaction: MOCK_TRANSACTIONS_RESPONSE.transactions[0] },
        });
      }
      if (target.includes('/transactions/tx-1') && init?.method === 'PATCH') {
        return createJsonResponse({
          success: true,
          data: {
            transaction: {
              ...MOCK_TRANSACTIONS_RESPONSE.transactions[0],
              title: 'Swiggy Updated',
            },
          },
        });
      }
      if (target.includes('/transactions/tx-1') && init?.method === 'DELETE') {
        return createJsonResponse({ success: true, data: { deletedId: 'tx-1' } });
      }
      if (target.includes('/transactions')) {
        return createJsonResponse({ success: true, data: MOCK_TRANSACTIONS_RESPONSE });
      }
      return createJsonResponse({ success: false, message: 'Unexpected call' }, 404);
    });

    renderAuthenticatedApp('/transactions');

    expect(await screen.findByText('Matching transactions')).toBeInTheDocument();
    expect(screen.getAllByText('+₹65,000').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('-₹1,240').length).toBeGreaterThanOrEqual(1);

    // Filter by type=expense
    fireEvent.click(screen.getByRole('button', { name: 'Expense', pressed: false }));
    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(([url]) => String(url).includes('type=expense'))
      ).toBe(true);
    });

    // Open Detail Modal
    fireEvent.click(screen.getByRole('button', { name: 'View Swiggy Instamart Groceries' }));
    expect(await screen.findByText('Transaction Details')).toBeInTheDocument();
    expect(screen.getByText('Weekly groceries')).toBeInTheDocument();

    // Switch to Edit Modal from Detail Modal
    fireEvent.click(screen.getByRole('button', { name: 'Correct Transaction' }));
    expect(await screen.findByText('Correct Transaction')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/title/i), { target: { value: 'Swiggy Updated' } });
    fireEvent.click(screen.getByRole('button', { name: /preview correction/i }));
    expect(await screen.findByText('Review correction')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm correction' }));

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          ([url, init]) => String(url).includes('/transactions/tx-1') && init?.method === 'PATCH'
        )
      ).toBe(true);
    });

    // Open Delete Confirmation Dialog and confirm delete
    fireEvent.click(screen.getByRole('button', { name: 'Delete Swiggy Instamart Groceries' }));
    expect(await screen.findByText('Delete Transaction')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Delete$/ }));

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          ([url, init]) => String(url).includes('/transactions/tx-1') && init?.method === 'DELETE'
        )
      ).toBe(true);
    });
  });

  it('retains input focus while typing multi-character Title and Amount values in Add Transaction modal', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      if (String(url).includes('/categories')) {
        return createJsonResponse({ success: true, data: { categories: MOCK_CATEGORIES } });
      }
      if (String(url).includes('/dashboard/summary')) {
        const month = new URL(String(url), 'http://localhost').searchParams.get('month');
        return createJsonResponse({ success: true, data: { ...MOCK_DASHBOARD, monthlySummary: { ...MOCK_DASHBOARD.monthlySummary, month } } });
      }
      return createJsonResponse({ success: false, message: 'Unexpected call' }, 404);
    });

    renderAuthenticatedApp('/dashboard');
    await screen.findByText('Hi, Arjun');

    fireEvent.click(screen.getByRole('button', { name: /add expense/i }));
    await screen.findByRole('dialog');

    const closeButton = screen.getByRole('button', { name: /close dialog/i });
    await waitFor(() => {
      expect(closeButton).toHaveFocus();
    });

    const titleInput = screen.getByLabelText(/title/i);
    titleInput.focus();
    expect(titleInput).toHaveFocus();

    for (const char of 'Grocery') {
      fireEvent.change(titleInput, { target: { value: `${titleInput.value}${char}` } });
      await new Promise((resolve) => setTimeout(resolve, 10));
      expect(titleInput).toHaveFocus();
    }
    expect(titleInput).toHaveValue('Grocery');
    expect(closeButton).not.toHaveFocus();

    const amountInput = screen.getByLabelText('Amount');
    amountInput.focus();
    expect(amountInput).toHaveFocus();

    for (const char of '12000') {
      fireEvent.change(amountInput, { target: { value: `${amountInput.value}${char}` } });
      await new Promise((resolve) => setTimeout(resolve, 10));
      expect(amountInput).toHaveFocus();
    }
    expect(amountInput).toHaveValue('12000');
    expect(closeButton).not.toHaveFocus();

    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('renders inline validation errors in TransactionFormModal without submitting invalid data', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      if (String(url).includes('/categories')) {
        return createJsonResponse({ success: true, data: { categories: MOCK_CATEGORIES } });
      }
      if (String(url).includes('/dashboard/summary')) {
        const month = new URL(String(url), 'http://localhost').searchParams.get('month');
        return createJsonResponse({ success: true, data: { ...MOCK_DASHBOARD, monthlySummary: { ...MOCK_DASHBOARD.monthlySummary, month } } });
      }
      return createJsonResponse({ success: false, message: 'Unexpected call' }, 404);
    });

    renderAuthenticatedApp('/dashboard');
    await screen.findByText('Hi, Arjun');

    fireEvent.click(screen.getByRole('button', { name: /add expense/i }));
    await screen.findByRole('dialog');

    fireEvent.click(screen.getByRole('button', { name: /save (income|expense)/i }));
    expect(await screen.findByText('Amount is required')).toBeInTheDocument();
    expect(screen.getByText('Please select a category')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '10.123' } });
    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'cat-food' } });
    fireEvent.click(screen.getByRole('button', { name: /save (income|expense)/i }));
    expect(await screen.findByText(/up to 2 decimal places/i)).toBeInTheDocument();

    expect(
      fetchMock.mock.calls.some(
        ([url, init]) => String(url).endsWith('/transactions') && init?.method === 'POST'
      )
    ).toBe(false);
  });

  it('shows upcoming Pro benefits, uses hosted Test Mode checkout, and preserves expiry after verification', async () => {
    let paid = false;
    const thirtyDaysLater = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
      const target = String(url);
      if (target.includes('/categories')) {
        return createJsonResponse({ success: true, data: { categories: MOCK_CATEGORIES } });
      }
      if (target.includes('/dashboard/summary')) {
        const month = new URL(String(url), 'http://localhost').searchParams.get('month');
        return createJsonResponse({ success: true, data: { ...MOCK_DASHBOARD, monthlySummary: { ...MOCK_DASHBOARD.monthlySummary, month } } });
      }
      if (target.endsWith('/payments/history')) {
        return createJsonResponse({
          success: true,
          data: {
            payments: paid
              ? [
                  {
                    id: 'pay-rec-1',
                    razorpayOrderId: 'order_test_123',
                    razorpayPaymentId: 'pay_test_456',
                    amount: 19900,
                    currency: 'INR',
                    status: 'paid',
                    description: 'RupeeFlow Pro Upgrade',
                    createdAt: '2026-12-09T08:00:00.000Z',
                    verifiedAt: '2026-12-09T08:01:00.000Z',
                    receiptAvailable: true,
                    isDemo: true,
                  },
                ]
              : [],
            membershipExpiresAt: paid ? thirtyDaysLater : null,
            daysRemaining: paid ? 30 : 0,
          },
        });
      }
      if (target.endsWith('/payments/create-order') && init?.method === 'POST') {
        return createJsonResponse(
          {
            success: true,
            data: {
              orderId: 'order_test_123',
              amount: 19900,
              currency: 'INR',
              keyId: 'rzp_test_demo_key',
            },
          },
          201
        );
      }
      if (target.endsWith('/payments/verify') && init?.method === 'POST') {
        paid = true;
        return createJsonResponse({
          success: true,
          message: 'Welcome to RupeeFlow Pro!',
          data: {
            status: 'paid',
            user: {
              id: 'u1',
              name: 'Arjun Mehta',
              email: 'arjun@example.com',
              isPro: true,
              isProExpired: false,
              daysRemaining: 30,
              proUpgradedAt: '2026-12-09T08:00:00.000Z',
              proExpiresAt: thirtyDaysLater,
            },
            orderId: 'order_test_123',
            paymentId: 'pay_test_456',
          },
        });
      }
      return createJsonResponse({ success: false, message: 'Unexpected call' }, 404);
    });

    let checkoutOptions;
    window.Razorpay = vi.fn(function (options) {
      checkoutOptions = options;
      this.on = vi.fn();
      this.open = vi.fn(() => {
        options.handler({
          razorpay_order_id: 'order_test_123',
          razorpay_payment_id: 'pay_test_456',
          razorpay_signature: 'valid_sig_789',
        });
      });
    });

    try {
      const { store, router } = renderAuthenticatedApp('/dashboard');
      await screen.findByText('Hi, Arjun');

      fireEvent.click(screen.getByRole('link', { name: 'Upgrade to Pro' }));
      expect(await screen.findByRole('heading', { name: 'RupeeFlow Pro membership' })).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Free Plan' })).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Pro Plan' })).toBeInTheDocument();
      expect(screen.getByRole('region', { name: 'Pricing plans' })).toHaveClass('grid-cols-1', 'md:grid-cols-2');
      expect(screen.getByText('Available with Pro')).toBeInTheDocument();
      for (const benefit of ['Category-wise monthly budgets', 'Savings goals', 'Advanced spending comparisons', 'PDF report export']) {
        expect(screen.getByText(benefit)).toBeInTheDocument();
      }
      expect(screen.queryByText('Coming soon')).not.toBeInTheDocument();
      expect(screen.getByText(/Pay ₹199 once for 30 days/)).toBeInTheDocument();
      expect(screen.getAllByText(/No automatic charges/).length).toBeGreaterThan(0);
      expect(screen.queryByText(/priority support|unlimited custom budgets|\/month/i)).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Current Plan' })).toBeDisabled();

      fireEvent.click(screen.getByRole('button', { name: /continue to test checkout/i }));
      expect(await screen.findByText('Complete your payment')).toBeInTheDocument();
      const checkoutRegion = screen.getByRole('region', { name: 'Razorpay checkout' });
      expect(checkoutRegion).toHaveClass('grid-cols-1', 'lg:grid-cols-2');
      expect(checkoutRegion.firstElementChild.classList.contains('bg-[#EDE9FE]')).toBe(true);
      expect(checkoutRegion.lastElementChild).toHaveClass('bg-white');
      expect(screen.getAllByText('Razorpay').length).toBeGreaterThan(0);
      expect(screen.queryByText('Razorpay Test Mode')).not.toBeInTheDocument();
      expect(screen.getByRole('list', { name: 'Available payment methods' })).toHaveTextContent('UPI');
      expect(screen.getByRole('list', { name: 'Available payment methods' })).toHaveTextContent('Cards');
      expect(screen.getByRole('list', { name: 'Available payment methods' })).toHaveTextContent('Net Banking');
      expect(screen.getByText('Total payable').parentElement).toHaveTextContent('₹199');
      expect(screen.getByText('Secure payments powered by Razorpay')).toBeInTheDocument();
      expect(screen.getByText('Demo payment · No real money charged')).toBeInTheDocument();
      expect(screen.queryByText(/256-bit SSL/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/hosted checkout\. RupeeFlow never asks/i)).not.toBeInTheDocument();
      expect(screen.queryByLabelText(/card number|expiry|cvv|upi id|select bank/i)).not.toBeInTheDocument();
      expect(screen.queryByRole('tablist', { name: 'Payment methods' })).not.toBeInTheDocument();
      expect(screen.queryByText(/GST|cancel anytime|monthly subscription/i)).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Pay ₹199' }));

      await waitFor(() => {
        expect(store.getState().auth.user?.isPro).toBe(true);
      });

      expect(await screen.findByText('Payment history')).toBeInTheDocument();
      expect(await screen.findByText('pay_test_456')).toBeInTheDocument();
      expect(screen.getByText(/Active · 30d left/i)).toBeInTheDocument();
      expect(checkoutOptions.key).toBe('rzp_test_demo_key');
      expect(checkoutOptions.description).toBe('RupeeFlow Pro · 30-day membership');
      expect(checkoutOptions.theme.color).toBe('#6D28D9');
      expect(checkoutOptions.prefill.vpa).toBeUndefined();
      expect(
        fetchMock.mock.calls.some(
          ([url, init]) => String(url).endsWith('/payments/verify') && init?.method === 'POST'
        )
      ).toBe(true);

      await router.navigate('/upgrade');
      expect(await screen.findByText('Your Pro membership is active')).toBeInTheDocument();
      expect(screen.getByText(/Access ends on/)).toBeInTheDocument();
      expect(screen.getByText('30 of 30 days remaining')).toBeInTheDocument();
      expect(screen.getAllByText(/Add 30 days · ₹199/).length).toBeGreaterThan(0);
    } finally {
      delete window.Razorpay;
    }
  });
});
