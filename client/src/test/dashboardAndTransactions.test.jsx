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
        return createJsonResponse({ success: true, data: MOCK_DASHBOARD });
      }
      return createJsonResponse({ success: false, message: 'Unexpected call' }, 404);
    });

    renderAuthenticatedApp('/dashboard');

    expect(await screen.findByText('Hi, Arjun')).toBeInTheDocument();
    expect(screen.getByText('₹49,260')).toBeInTheDocument();
    expect(screen.getByText('₹65,000')).toBeInTheDocument();
    expect(screen.getAllByText('₹15,740').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('+12.5%')).toBeInTheDocument();
    expect(screen.getByText('Monthly Cash Flow')).toBeInTheDocument();
    expect(screen.getByText('Category Breakdown')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Housing/Rent' })).toBeInTheDocument();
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
        return createJsonResponse({ success: true, data: MOCK_DASHBOARD });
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

    const incomeRadio = screen.getByRole('radio', { name: 'Income' });
    expect(incomeRadio).toHaveAttribute('aria-checked', 'true');

    fireEvent.change(screen.getByLabelText(/title/i), { target: { value: 'Bonus' } });
    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '5000.50' } });
    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'cat-sal' } });
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2026-10-15' } });

    fireEvent.click(screen.getByRole('button', { name: /save transaction/i }));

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
        return createJsonResponse({ success: true, data: MOCK_DASHBOARD });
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

    expect(await screen.findByText('2 transactions')).toBeInTheDocument();
    expect(screen.getAllByText('+₹65,000').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('-₹1,240').length).toBeGreaterThanOrEqual(1);

    // Filter by type=expense
    fireEvent.change(screen.getByLabelText('Filter by transaction type'), {
      target: { value: 'expense' },
    });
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
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    expect(await screen.findByText('Edit Transaction')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/title/i), { target: { value: 'Swiggy Updated' } });
    fireEvent.click(screen.getByRole('button', { name: /update transaction/i }));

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
        return createJsonResponse({ success: true, data: MOCK_DASHBOARD });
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
        return createJsonResponse({ success: true, data: MOCK_DASHBOARD });
      }
      return createJsonResponse({ success: false, message: 'Unexpected call' }, 404);
    });

    renderAuthenticatedApp('/dashboard');
    await screen.findByText('Hi, Arjun');

    fireEvent.click(screen.getByRole('button', { name: /add expense/i }));
    await screen.findByRole('dialog');

    fireEvent.click(screen.getByRole('button', { name: /save transaction/i }));
    expect(await screen.findByText('Amount is required')).toBeInTheDocument();
    expect(screen.getByText('Please select a category')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '10.123' } });
    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'cat-food' } });
    fireEvent.click(screen.getByRole('button', { name: /save transaction/i }));
    expect(await screen.findByText(/up to 2 decimal places/i)).toBeInTheDocument();

    expect(
      fetchMock.mock.calls.some(
        ([url, init]) => String(url).endsWith('/transactions') && init?.method === 'POST'
      )
    ).toBe(false);
  });

  it('navigates /upgrade -> /upgrade/checkout, switches payment tabs, verifies Razorpay payment, and redirects to /payments', async () => {
    let paid = false;
    const thirtyDaysLater = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
      const target = String(url);
      if (target.includes('/categories')) {
        return createJsonResponse({ success: true, data: { categories: MOCK_CATEGORIES } });
      }
      if (target.includes('/dashboard/summary')) {
        return createJsonResponse({ success: true, data: MOCK_DASHBOARD });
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
                  },
                ]
              : [],
            nextBillingDate: paid ? thirtyDaysLater : null,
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

    window.Razorpay = vi.fn().mockImplementation((options) => ({
      on: vi.fn(),
      open: vi.fn(() => {
        options.handler({
          razorpay_order_id: 'order_test_123',
          razorpay_payment_id: 'pay_test_456',
          razorpay_signature: 'valid_sig_789',
        });
      }),
    }));

    try {
      const { store } = renderAuthenticatedApp('/dashboard');
      await screen.findByText('Hi, Arjun');

      fireEvent.click(screen.getByRole('button', { name: /upgrade to pro \(₹199\)/i }));
      expect(await screen.findByText('Upgrade Your Financial Tracking')).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Free Plan' })).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Pro Plan' })).toBeInTheDocument();
      expect(screen.getByText('Recommended')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Current Plan' })).toBeDisabled();

      fireEvent.click(screen.getByRole('button', { name: /pay with razorpay/i }));
      expect(await screen.findByText('Choose Payment Method')).toBeInTheDocument();
      expect(screen.getByText('Includes ₹30.36 GST (18%)')).toBeInTheDocument();
      expect(screen.getByDisplayValue('success@razorpay')).toBeInTheDocument();

      fireEvent.click(screen.getByRole('tab', { name: 'Card' }));
      expect(screen.getByPlaceholderText('4111 •••• •••• 1111')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('tab', { name: 'UPI / QR' }));

      fireEvent.click(screen.getByRole('button', { name: /pay ₹199\.00 now/i }));

      await waitFor(() => {
        expect(store.getState().auth.user?.isPro).toBe(true);
      });

      expect(await screen.findByText('Monthly Razorpay Invoices')).toBeInTheDocument();
      expect(await screen.findByText('pay_test_456')).toBeInTheDocument();
      expect(screen.getByText(/Active · 30d left/i)).toBeInTheDocument();
      expect(
        fetchMock.mock.calls.some(
          ([url, init]) => String(url).endsWith('/payments/verify') && init?.method === 'POST'
        )
      ).toBe(true);
    } finally {
      delete window.Razorpay;
    }
  });
});
