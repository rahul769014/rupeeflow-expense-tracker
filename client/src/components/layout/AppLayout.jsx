import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { logoutUser } from '../../store/slices/authSlice.js';
import {
  openCreateTransactionModal,
  setMobileDrawerOpen,
  showToast,
} from '../../store/slices/uiSlice.js';
import { ConfirmDialog } from '../transactions/ConfirmDialog.jsx';
import { TransactionDetailModal } from '../transactions/TransactionDetailModal.jsx';
import { TransactionFormModal } from '../transactions/TransactionFormModal.jsx';
import { useSubscriptionTimer } from '../../utils/subscriptionTimer.js';
import { BrandLogo } from './BrandLogo.jsx';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', mobileLabel: 'Home', icon: 'dashboard' },
  { to: '/transactions', label: 'Transactions', mobileLabel: 'Ledger', icon: 'receipt_long' },
  { to: '/payments', label: 'Payment History', mobileLabel: 'Payments', icon: 'payments' },
  { to: '/settings', label: 'Settings', mobileLabel: 'Settings', icon: 'settings' },
];

const PAGE_TITLES = {
  '/dashboard': 'Dashboard',
  '/transactions': 'Transactions',
  '/payments': 'Payment History',
  '/settings': 'Account Settings',
  '/upgrade': 'Upgrade to Pro',
  '/upgrade/checkout': 'Checkout',
};

function getInitials(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function AppLayout() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const user = useSelector((state) => state.auth.user);
  const isMobileDrawerOpen = useSelector((state) => state.ui.isMobileDrawerOpen);

  const pageTitle = PAGE_TITLES[location.pathname] || 'RupeeFlow';
  const isPaymentsRoute = location.pathname === '/payments';
  const initials = getInitials(user?.name);
  const timer = useSubscriptionTimer(user?.proExpiresAt, Boolean(user?.isPro));
  const activeDaysLeftLabel = timer.hasExpiry
    ? timer.shortLabel
    : user?.daysRemaining
      ? `${user.daysRemaining}d left`
      : '30d left';

  useEffect(() => {
    dispatch(setMobileDrawerOpen(false));
  }, [location.pathname, dispatch]);

  useEffect(() => {
    if (!isMobileDrawerOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        dispatch(setMobileDrawerOpen(false));
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isMobileDrawerOpen, dispatch]);

  const handleLogout = async () => {
    await dispatch(logoutUser());
    dispatch(showToast({ type: 'info', message: 'You have been logged out.' }));
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen bg-surface text-on-surface flex flex-col lg:flex-row">
      {/* Desktop Fixed Left Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-surface-card border-r border-outline-variant justify-between z-20">
        <div className="flex flex-col gap-6 p-6">
          <Link
            to="/dashboard"
            className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
          >
            <BrandLogo />
          </Link>

          <nav aria-label="Main navigation" className="flex flex-col gap-1.5">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  [
                    'flex items-center gap-3 px-3.5 py-2.5 rounded transition-colors duration-state-change ease-state-change',
                    isActive
                      ? 'bg-primary-container text-on-primary-container'
                      : 'text-on-surface-variant hover:bg-surface-subtle hover:text-on-surface',
                  ].join(' ')
                }
              >
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  {item.icon}
                </span>
                <span className="font-label text-label-lg">{item.label}</span>
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="p-6 border-t border-outline-variant flex flex-col gap-2">
          <NavLink
            to="/upgrade"
            className={({ isActive }) =>
              [
                'w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded transition-colors duration-state-change ease-state-change',
                isActive
                  ? 'bg-primary-container text-on-primary-container'
                  : 'bg-primary-container/50 text-on-primary-container hover:bg-primary-container',
              ].join(' ')
            }
          >
            <span className="flex items-center gap-2">
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                workspace_premium
              </span>
              <span className="font-label text-label-md">
                {user?.isPro
                  ? 'RupeeFlow Pro'
                  : user?.isProExpired
                    ? 'Pro Expired · Renew'
                    : 'Upgrade to Pro'}
              </span>
            </span>
            <span className="font-label text-label-sm tabular-nums">
              {user?.isPro ? activeDaysLeftLabel : user?.isProExpired ? 'Renew' : '₹199'}
            </span>
          </NavLink>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded text-on-surface-variant hover:bg-expense-container hover:text-on-expense-container transition-colors duration-state-change ease-state-change cursor-pointer"
          >
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              logout
            </span>
            <span className="font-label text-label-lg">Logout</span>
          </button>
        </div>
      </aside>

      {/* Mobile Slide-Out Drawer */}
      {isMobileDrawerOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            aria-hidden="true"
            onClick={() => dispatch(setMobileDrawerOpen(false))}
            className="fixed inset-0 bg-on-surface/50"
          />
          <aside
            aria-label="Mobile navigation drawer"
            className="relative w-64 max-w-xs min-h-screen bg-surface-card border-r border-outline-variant flex flex-col justify-between p-6 z-10"
          >
            <div className="flex flex-col gap-6">
              <div className="flex items-center justify-between">
                <Link
                  to="/dashboard"
                  onClick={() => dispatch(setMobileDrawerOpen(false))}
                  className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
                >
                  <BrandLogo />
                </Link>
                <button
                  type="button"
                  aria-label="Close navigation"
                  onClick={() => dispatch(setMobileDrawerOpen(false))}
                  className="w-8 h-8 rounded text-on-surface-variant hover:bg-surface-subtle flex items-center justify-center cursor-pointer"
                >
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                    close
                  </span>
                </button>
              </div>

              <nav aria-label="Mobile drawer navigation" className="flex flex-col gap-1.5">
                {NAV_ITEMS.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) =>
                      [
                        'flex items-center gap-3 px-3.5 py-2.5 rounded transition-colors duration-state-change',
                        isActive
                          ? 'bg-primary-container text-on-primary-container'
                          : 'text-on-surface-variant hover:bg-surface-subtle hover:text-on-surface',
                      ].join(' ')
                    }
                  >
                    <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                      {item.icon}
                    </span>
                    <span className="font-label text-label-lg">{item.label}</span>
                  </NavLink>
                ))}
              </nav>
            </div>

            <div className="pt-4 border-t border-outline-variant flex flex-col gap-2">
              <NavLink
                to="/upgrade"
                className={({ isActive }) =>
                  [
                    'w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded transition-colors duration-state-change',
                    isActive
                      ? 'bg-primary-container text-on-primary-container'
                      : 'bg-primary-container/50 text-on-primary-container hover:bg-primary-container',
                  ].join(' ')
                }
              >
                <span className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    workspace_premium
                  </span>
                  <span className="font-label text-label-md">
                    {user?.isPro
                      ? 'RupeeFlow Pro'
                      : user?.isProExpired
                        ? 'Pro Expired · Renew'
                        : 'Upgrade to Pro'}
                  </span>
                </span>
                <span className="font-label text-label-sm tabular-nums">
                  {user?.isPro ? activeDaysLeftLabel : user?.isProExpired ? 'Renew' : '₹199'}
                </span>
              </NavLink>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded text-on-surface-variant hover:bg-expense-container hover:text-on-expense-container cursor-pointer"
              >
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  logout
                </span>
                <span className="font-label text-label-lg">Logout</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 lg:pl-64 flex flex-col min-h-screen">
        {/* Sticky Top Header Bar */}
        <header className="sticky top-0 z-10 bg-surface-card border-b border-outline-variant px-3 sm:px-6 lg:px-8 py-3.5 sm:py-4 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation"
              onClick={() => dispatch(setMobileDrawerOpen(true))}
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded border border-outline-variant text-on-surface hover:bg-surface-subtle shrink-0 cursor-pointer"
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                menu
              </span>
            </button>
            <h1 className="font-headline text-title-md sm:text-headline-md text-on-surface truncate">
              {pageTitle}
            </h1>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {isPaymentsRoute && (
              <Link
                to="/upgrade"
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 sm:px-3.5 sm:py-2.5 rounded bg-primary-container text-on-primary-container hover:opacity-90 font-label text-label-md sm:text-label-lg transition-opacity duration-state-change whitespace-nowrap"
              >
                <span aria-hidden="true">⚡</span>
                <span>Renew Plan</span>
              </Link>
            )}

            <button
              type="button"
              onClick={() => dispatch(openCreateTransactionModal('income'))}
              className="hidden sm:inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded bg-surface-card text-on-surface border border-outline-variant hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 transition-colors duration-state-change ease-state-change cursor-pointer"
            >
              <span
                className="material-symbols-outlined text-title-md text-on-income-container"
                aria-hidden="true"
              >
                add
              </span>
              <span className="font-label text-label-lg">Add Income</span>
            </button>

            <button
              type="button"
              aria-label="Add Expense"
              onClick={() => dispatch(openCreateTransactionModal('expense'))}
              className={[
                'items-center justify-center gap-1 sm:gap-2 px-2.5 py-2 sm:px-4 sm:py-2.5 rounded bg-primary text-on-primary hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 transition-colors duration-state-change ease-state-change shadow-sm cursor-pointer',
                isPaymentsRoute ? 'hidden sm:inline-flex' : 'inline-flex',
              ].join(' ')}
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                add
              </span>
              <span className="font-label text-label-md sm:text-label-lg whitespace-nowrap">
                <span className="hidden min-[400px]:inline">Add </span>Expense
              </span>
            </button>

            {user?.isPro ? (
              <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-primary-container text-on-primary-container font-label text-label-md shrink-0 tabular-nums">
                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                  workspace_premium
                </span>
                <span>Pro · {activeDaysLeftLabel}</span>
              </span>
            ) : user?.isProExpired ? (
              <Link
                to="/upgrade"
                className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-label text-label-md shrink-0 hover:opacity-90"
              >
                <span>Pro Expired · Renew</span>
              </Link>
            ) : null}

            <Link
              to="/settings"
              aria-label="Account settings"
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-primary-container text-on-primary-container border border-outline-variant flex items-center justify-center font-label text-label-lg hover:opacity-90 transition-opacity duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary shrink-0"
            >
              {initials}
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 pb-24 lg:pb-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>

      {/* Global Transaction Modals */}
      <TransactionFormModal />
      <TransactionDetailModal />
      <ConfirmDialog />

      {/* Fixed Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile bottom navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-20 bg-surface-card border-t border-outline-variant px-2 py-2 grid grid-cols-4 gap-1"
      >
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              [
                'flex flex-col items-center justify-center gap-0.5 py-1 rounded transition-colors duration-state-change',
                isActive ? 'text-primary' : 'text-on-surface-variant',
              ].join(' ')
            }
          >
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              {item.icon}
            </span>
            <span className="font-label text-label-sm">{item.mobileLabel}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
