import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { routeConfig } from '../router/router.jsx';
import { clearCachedCsrfToken } from '../services/apiClient.js';
import { createAppStore } from '../store/store.js';

function createJsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function renderApp({ initialEntries = ['/'], authOverrides = {} } = {}) {
  const store = createAppStore({
    auth: {
      user: null,
      isAuthenticated: false,
      authStatus: 'unauthenticated',
      loading: false,
      profileLoading: false,
      passwordLoading: false,
      error: null,
      fieldErrors: [],
      sessionExpiredMessage: null,
      ...authOverrides,
    },
  });

  const router = createMemoryRouter(routeConfig, { initialEntries });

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

describe('Routing, Auth Forms, AppLayout & Settings', () => {
  beforeEach(() => {
    clearCachedCsrfToken();
    document.cookie = 'csrfToken=; Max-Age=0; path=/';
    vi.restoreAllMocks();
  });

  it('shows the read-only demo account notice on Settings', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(createJsonResponse({ success: true, data: [] }));
    renderApp({
      initialEntries: ['/settings'],
      authOverrides: {
        authStatus: 'authenticated', isAuthenticated: true,
        user: { id: 'demo', name: 'Demo user', isDemoSession: true },
      },
    });
    expect(await screen.findByRole('heading', { name: 'Profile Information' }, { timeout: 5000 })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Danger Zone' }, { timeout: 5000 })).toBeInTheDocument();
    expect(await screen.findByText(/clear all transactions is disabled for demo accounts/i, {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Clear All Transactions' })).toBeDisabled();
  });

  it('redirects unauthenticated users from /dashboard to /login', async () => {
    renderApp({
      initialEntries: ['/dashboard'],
      authOverrides: { authStatus: 'unauthenticated', isAuthenticated: false },
    });

    expect(await screen.findByRole('heading', { name: /welcome back/i }, { timeout: 5000 })).toBeInTheDocument();
  });

  it('redirects authenticated users from /login to /dashboard', async () => {
    renderApp({
      initialEntries: ['/login'],
      authOverrides: {
        authStatus: 'authenticated',
        isAuthenticated: true,
        user: { id: 'u1', name: 'Arjun Mehta', email: 'arjun@example.com' },
      },
    });

    expect(await screen.findByRole('heading', { name: 'Home', level: 1 })).toBeInTheDocument();
  });

  it('shows neutral loader instead of redirecting while authStatus is checking', () => {
    renderApp({
      initialEntries: ['/dashboard'],
      authOverrides: { authStatus: 'checking', isAuthenticated: false },
    });

    expect(screen.getByRole('status')).toHaveTextContent(/loading rupeeflow/i);
    expect(screen.queryByRole('heading', { name: /welcome back/i })).not.toBeInTheDocument();
  });

  it('requires manual login after registration and protects the dashboard', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, options) => {
      const target = String(url);
      if (target.endsWith('/auth/csrf-token')) return createJsonResponse({ success: true, data: { csrfToken: 'test-csrf' } });
      if (target.endsWith('/auth/register')) return createJsonResponse({ success: true, data: { user: { id: 'new-user' } } }, 201);
      if (target.endsWith('/auth/login')) {
        const { password } = JSON.parse(options.body);
        return password === 'Password123'
          ? createJsonResponse({ success: true, data: { user: { id: 'new-user', name: 'Test User' }, csrfToken: 'login-csrf' } })
          : createJsonResponse({ success: false, message: 'Invalid email or password' }, 401);
      }
      return createJsonResponse({ success: false, message: 'Authentication required' }, 401);
    });
    const { store, router } = renderApp({ initialEntries: ['/register'] });
    fireEvent.change(await screen.findByLabelText('Full Name'), { target: { value: 'Test User' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'new@example.test' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'Password123' } });
    fireEvent.change(screen.getByLabelText('Confirm Password'), { target: { value: 'Password123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create Account' }));
    expect(await screen.findByText('Account created successfully. Please log in.')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
    expect(store.getState().auth.isAuthenticated).toBe(false);
    expect(store.getState().auth.user).toBeNull();
    expect(screen.getByLabelText('Email')).toHaveValue('');
    expect(screen.getByLabelText('Password')).toHaveValue('');
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/auth/login'))).toBe(false);
    await act(async () => { await router.navigate('/dashboard'); });
    expect(await screen.findByRole('heading', { name: 'Welcome Back' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'new@example.test' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'Wrong123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Log In' }));
    expect(await screen.findByText('Invalid email or password')).toBeInTheDocument();
    expect(store.getState().auth.isAuthenticated).toBe(false);
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'Password123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Log In' }));
    await waitFor(() => expect(store.getState().auth.isAuthenticated).toBe(true));
  });

  it('ends a demo session before registration and stops if logout fails', async () => {
    let logoutAttempts = 0;
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const target = String(url);
      if (target.endsWith('/auth/csrf-token')) return createJsonResponse({ success: true, data: { csrfToken: 'csrf' } });
      if (target.endsWith('/auth/logout')) {
        logoutAttempts++;
        return logoutAttempts === 1
          ? createJsonResponse({ success: false, message: 'Logout failed' }, 503)
          : createJsonResponse({ success: true, data: null });
      }
      if (target.endsWith('/auth/register')) return createJsonResponse({ success: true, data: { user: { id: 'new-user' } } }, 201);
      return createJsonResponse({ success: false }, 401);
    });
    const { store } = renderApp({
      initialEntries: ['/register'],
      authOverrides: { isAuthenticated: true, authStatus: 'authenticated', user: { id: 'demo', isDemoSession: true } },
    });
    fireEvent.change(await screen.findByLabelText('Full Name'), { target: { value: 'Test User' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'new@example.test' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'Password123' } });
    fireEvent.change(screen.getByLabelText('Confirm Password'), { target: { value: 'Password123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create Account' }));
    expect(await screen.findByText('Logout failed')).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/auth/register'))).toBe(false);
    expect(store.getState().auth.isAuthenticated).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Create Account' }));
    expect(await screen.findByText('Account created successfully. Please log in.')).toBeInTheDocument();
    expect(store.getState().auth.isAuthenticated).toBe(false);
  });

  it('validates RegisterPage inputs including >72 UTF-8 bytes password and password mismatch', async () => {
    renderApp({ initialEntries: ['/register'] });

    fireEvent.click(await screen.findByRole('button', { name: /create account/i }));
    expect(await screen.findByText('Full name is required')).toBeInTheDocument();
    expect(screen.getByText('Email is required')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Full Name'), { target: { value: 'Arjun Mehta' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'arjun@example.com' } });
    // 25 4-byte emoji chars + 'A1' = 102 UTF-8 bytes (> 72)
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: `${'😀'.repeat(20)}A1` },
    });
    fireEvent.change(screen.getByLabelText('Confirm Password'), { target: { value: 'Different1' } });
    fireEvent.click(screen.getByRole('button', { name: /create account/i }));

    expect(await screen.findByText('Password must not exceed 72 UTF-8 bytes')).toBeInTheDocument();
    expect(screen.getByText('Passwords do not match')).toBeInTheDocument();
  });

  it('validates LoginPage inputs inline before submitting', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    renderApp({ initialEntries: ['/login'] });

    fireEvent.click(screen.getByRole('button', { name: /log in/i }));
    expect(await screen.findByText('Email is required')).toBeInTheDocument();
    expect(screen.getByText('Password is required')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'invalid-email' } });
    fireEvent.click(screen.getByRole('button', { name: /log in/i }));
    expect(await screen.findByText('Please enter a valid email address')).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('submits valid LoginPage credentials and navigates to /dashboard', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(createJsonResponse({ success: true, data: { csrfToken: 'csrf-a' } }))
      .mockResolvedValueOnce(
        createJsonResponse({
          success: true,
          data: { user: { id: 'u1', name: 'Arjun Mehta', email: 'arjun@example.com' } },
        })
      );

    const { store } = renderApp({ initialEntries: ['/login'] });

    const passwordInput = screen.getByLabelText('Password');
    expect(passwordInput).toHaveAttribute('type', 'password');
    fireEvent.click(screen.getByRole('button', { name: 'Show password' }));
    expect(passwordInput).toHaveAttribute('type', 'text');

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'arjun@example.com' } });
    fireEvent.change(passwordInput, { target: { value: 'Password1' } });
    fireEvent.click(screen.getByRole('button', { name: /log in/i }));

    expect(await screen.findByRole('heading', { name: 'Home', level: 1 })).toBeInTheDocument();
    expect(store.getState().auth.isAuthenticated).toBe(true);
  });

  it('fills demo credentials and signs in when clicking Try Demo Account on LoginPage', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(createJsonResponse({ success: true, data: { csrfToken: 'csrf-d1' } }))
      .mockResolvedValueOnce(
        createJsonResponse({
          success: true,
          data: {
            user: { id: 'demo-1', name: 'Aarav Sharma', email: 'demo@rupeeflow.app' },
            csrfToken: 'csrf-d2',
          },
        })
      );

    const { store } = renderApp({ initialEntries: ['/login'] });

    fireEvent.click(screen.getByRole('button', { name: /try demo account/i }));

    expect(await screen.findByRole('heading', { name: 'Home', level: 1 })).toBeInTheDocument();
    expect(store.getState().auth.user?.email).toBe('demo@rupeeflow.app');

    const loginCall = fetchMock.mock.calls.find(
      ([url, init]) => String(url).endsWith('/auth/login') && init?.method === 'POST'
    );
    expect(loginCall).toBeDefined();
    expect(JSON.parse(loginCall[1].body)).toEqual({
      email: 'demo@rupeeflow.app',
      password: 'Demo@1234',
    });
  });

  it('renders approved navigation in AppLayout with Upgrade to Pro link and navigates to /upgrade', async () => {
    renderApp({
      initialEntries: ['/dashboard'],
      authOverrides: {
        authStatus: 'authenticated',
        isAuthenticated: true,
        user: { id: 'u1', name: 'Arjun Mehta', email: 'arjun@example.com', isPro: false },
      },
    });

    expect(screen.getAllByRole('link', { name: /^home$/i }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: /transactions/i }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: /payment history/i }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: /my account/i }).length).toBeGreaterThan(0);
    const upgradeLinks = screen.getAllByRole('link', { name: /upgrade to pro/i });
    expect(upgradeLinks.length).toBeGreaterThan(0);
    expect(screen.getAllByText(/budgets \(pro\)/i).length).toBeGreaterThan(0);

    fireEvent.click(upgradeLinks[0]);
    expect(await screen.findByText('RupeeFlow Pro membership')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Free Plan' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Pro Plan' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /view payment history/i })).toHaveAttribute(
      'href',
      '/payments'
    );
  });

  it('renders responsive payment history, filters statuses, restricts receipts to verified payments, and prints a demo receipt', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
      if (String(url).endsWith('/auth/csrf-token')) {
        return createJsonResponse({ success: true, data: { csrfToken: 'payment-test-csrf' } });
      }
      if (String(url).endsWith('/reconcile') && init?.method === 'POST') {
        return createJsonResponse({ success: true, data: { status: 'pending', receiptAvailable: false } });
      }
      if (String(url).endsWith('/payments/history')) {
        return createJsonResponse({
          success: true,
          data: {
            payments: [
              {
                id: 'inv-1',
                razorpayOrderId: 'order_paid_1',
                razorpayPaymentId: 'pay_paid_1',
                amount: 19900,
                currency: 'INR',
                status: 'paid',
                description: 'RupeeFlow Pro Upgrade',
                createdAt: '2026-12-09T08:00:00.000Z',
                isDemo: true,
              },
              {
                id: 'inv-2',
                razorpayOrderId: 'order_fail_2',
                razorpayPaymentId: null,
                amount: 19900,
                currency: 'INR',
                status: 'failed',
                description: 'RupeeFlow Pro Upgrade',
                createdAt: '2026-12-08T08:00:00.000Z',
              },
              {
                id: 'inv-3',
                razorpayOrderId: 'order_pending_3',
                lastAttemptPaymentId: null,
                amount: 19900,
                currency: 'INR',
                status: 'pending',
                createdAt: '2026-12-07T08:00:00.000Z',
                verifiedAt: null,
                receiptAvailable: false,
              },
            ],
          },
        });
      }
      return createJsonResponse({ success: false, message: 'Unexpected call' }, 404);
    });

    renderApp({
      initialEntries: ['/payments'],
      authOverrides: {
        authStatus: 'authenticated',
        isAuthenticated: true,
        user: {
          id: 'u1',
          name: 'Arjun Mehta',
          email: 'arjun@example.com',
          isPro: true,
          proUpgradedAt: '2026-12-09T08:00:00.000Z',
        },
      },
    });

    expect(await screen.findByText('Payment history')).toBeInTheDocument();
    expect(await screen.findByText('1 verified payment')).toBeInTheDocument();
    expect(screen.getByText('pay_paid_1')).toBeInTheDocument();
    expect(screen.getByText('order_fail_2')).toBeInTheDocument();
    expect(screen.getByText('order_pending_3')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'View receipt for order_pending_3' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Recheck payment order_pending_3' })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Filter payments by status'), {
      target: { value: 'paid' },
    });
    expect(screen.getByText('pay_paid_1')).toBeInTheDocument();
    expect(screen.queryByText('order_fail_2')).not.toBeInTheDocument();

    // Reset status filter and search by order ID
    fireEvent.change(screen.getByLabelText('Filter payments by status'), {
      target: { value: 'all' },
    });
    fireEvent.change(screen.getByLabelText('Search payment or order ID'), {
      target: { value: 'order_fail_2' },
    });
    expect(screen.getByText('order_fail_2')).toBeInTheDocument();
    expect(screen.queryByText('pay_paid_1')).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Search payment or order ID'), {
      target: { value: '' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Recheck payment order_pending_3' }));
    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/payments/order_pending_3/reconcile'),
      expect.objectContaining({ method: 'POST' })
    ));
    expect(await screen.findByText('Payment is still pending with Razorpay.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'View receipt for pay_paid_1' }));
    expect(await screen.findByText('Demo payment receipt')).toBeInTheDocument();
    expect(screen.getByText('Demo payment · No real money charged')).toBeInTheDocument();
    expect(screen.getByText('Payment verified')).toBeInTheDocument();
    expect(screen.getByText('Not recorded in this legacy payment record')).toBeInTheDocument();
    expect(screen.getAllByText('Not recorded').length).toBeGreaterThan(0);
    expect(screen.getByText(/not a GST invoice or tax invoice/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Print receipt' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Download PDF' })).toBeInTheDocument();
    expect(screen.queryByText(/GST \(18%\)|₹168\.64|₹30\.36/)).not.toBeInTheDocument();
  });

  it('displays 30-day countdown when active Pro and renewal prompt when Pro is expired on /upgrade', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      createJsonResponse({ success: true, data: { payments: [], nextBillingDate: null, daysRemaining: 0 } })
    );

    const futureExpiry = new Date(Date.now() + 29.5 * 24 * 60 * 60 * 1000).toISOString();
    renderApp({
      initialEntries: ['/upgrade'],
      authOverrides: {
        authStatus: 'authenticated',
        isAuthenticated: true,
        user: {
          id: 'u-active',
          name: 'Active Pro',
          email: 'active@example.com',
          isPro: true,
          isProExpired: false,
          daysRemaining: 30,
          proExpiresAt: futureExpiry,
        },
      },
    });

    expect(await screen.findByText('Your Pro membership is active')).toBeInTheDocument();
    expect(screen.getByText('30 of 30 days remaining')).toBeInTheDocument();
    const extendLinks = screen.getAllByRole('link', { name: /add 30 days/i });
    expect(extendLinks.length).toBeGreaterThan(0);
    expect(extendLinks[0]).toHaveAttribute('href', '/upgrade/checkout');

    // Expired Pro state
    const pastExpiry = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
    renderApp({
      initialEntries: ['/upgrade'],
      authOverrides: {
        authStatus: 'authenticated',
        isAuthenticated: true,
        user: {
          id: 'u-expired',
          name: 'Expired Pro',
          email: 'expired@example.com',
          isPro: false,
          isProExpired: true,
          daysRemaining: 0,
          proExpiresAt: pastExpiry,
        },
      },
    });

    expect(await screen.findByText('Your Pro membership has expired')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /renew for 30 days · ₹199/i })).toBeInTheDocument();
    expect(screen.getAllByText('Pro Expired · Renew').length).toBeGreaterThan(0);
  });

  it('allows updating profile name on SettingsPage and validates password change', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
      const target = String(url);
      if (target.endsWith('/payments/history')) {
        return createJsonResponse({ success: true, data: { payments: [] } });
      }
      if (target.endsWith('/auth/csrf-token')) {
        return createJsonResponse({ success: true, data: { csrfToken: 'csrf-s' } });
      }
      if (target.endsWith('/users/profile') && init?.method === 'PATCH') {
        return createJsonResponse({
          success: true,
          data: { user: { id: 'u1', name: 'Arjun M', email: 'arjun@example.com', isPro: false } },
        });
      }
      return createJsonResponse({ success: false, message: 'Unexpected call' }, 404);
    });

    renderApp({
      initialEntries: ['/settings'],
      authOverrides: {
        authStatus: 'authenticated',
        isAuthenticated: true,
        user: { id: 'u1', name: 'Arjun Mehta', email: 'arjun@example.com', isPro: false },
      },
    });

    const nameInput = await screen.findByLabelText('Full Name');
    fireEvent.change(nameInput, { target: { value: 'Arjun M' } });
    fireEvent.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      expect(screen.getByText('Profile updated successfully.')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /update password/i }));
    expect(await screen.findByText('Current password is required')).toBeInTheDocument();
  });

  it('renders Billing & Payment History, Data Export, and Danger Zone on SettingsPage', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
      const target = String(url);
      if (target.endsWith('/payments/history')) {
        return createJsonResponse({
          success: true,
          data: {
            payments: [
              {
                id: 'p1',
                razorpayOrderId: 'order_paid_1',
                razorpayPaymentId: 'pay_paid_1',
                amount: 19900,
                currency: 'INR',
                status: 'paid',
                description: 'RupeeFlow Pro Upgrade',
                createdAt: '2026-12-09T08:00:00.000Z',
              },
              {
                id: 'p2',
                razorpayOrderId: 'order_fail_2',
                razorpayPaymentId: null,
                amount: 19900,
                currency: 'INR',
                status: 'failed',
                description: 'RupeeFlow Pro Upgrade',
                createdAt: '2026-12-08T08:00:00.000Z',
              },
            ],
          },
        });
      }
      if (target.endsWith('/auth/csrf-token')) {
        return createJsonResponse({ success: true, data: { csrfToken: 'csrf-reset' } });
      }
      if (target.endsWith('/transactions') && init?.method === 'DELETE') {
        return createJsonResponse({ success: true, data: { deletedCount: 3 } });
      }
      if (target.includes('/dashboard/summary')) {
        return createJsonResponse({
          success: true,
          data: {
            overall: { totalIncomePaise: 0, totalExpensesPaise: 0, availableBalancePaise: 0 },
            monthlySummary: { month: '2026-12', incomePaise: 0, expensesPaise: 0, netPaise: 0 },
            monthlyCashFlow: [],
            categoryExpenseBreakdown: [],
            recentTransactions: [],
          },
        });
      }
      return createJsonResponse({ success: false, message: 'Unexpected call' }, 404);
    });

    renderApp({
      initialEntries: ['/settings'],
      authOverrides: {
        authStatus: 'authenticated',
        isAuthenticated: true,
        user: {
          id: 'u1',
          name: 'Arjun Mehta',
          email: 'arjun@example.com',
          isPro: true,
          proUpgradedAt: '2026-12-09T08:00:00.000Z',
          createdAt: '2026-12-01T08:00:00.000Z',
        },
      },
    });

    expect(await screen.findByText('pay_paid_1')).toBeInTheDocument();
    expect(screen.getByText('order_fail_2')).toBeInTheDocument();
    expect(screen.getByText('Paid')).toBeInTheDocument();
    expect(screen.getByText('Failed')).toBeInTheDocument();
    expect(screen.getByText(/Pro Member · \d+d left/i)).toBeInTheDocument();
    expect(screen.getByText('RupeeFlow Pro — Active')).toBeInTheDocument();
    expect(screen.getByText('INR (₹) — Indian Numbering System (1,00,000)')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /export transactions \(csv\)/i })).toBeInTheDocument();

    // Open Danger Zone modal and require RESET confirmation
    fireEvent.click(screen.getByRole('button', { name: /clear all transactions/i }));
    const confirmBtn = await screen.findByRole('button', { name: /confirm clear all/i });
    expect(confirmBtn).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Type RESET to confirm'), {
      target: { value: 'RESET' },
    });
    expect(confirmBtn).not.toBeDisabled();
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          ([url, init]) => String(url).endsWith('/transactions') && init?.method === 'DELETE'
        )
      ).toBe(true);
    });
  });

  it('renders NotFoundPage for unknown routes', async () => {
    renderApp({ initialEntries: ['/non-existent-route'] });
    expect(await screen.findByRole('heading', { name: /page not found/i })).toBeInTheDocument();
  });
});
