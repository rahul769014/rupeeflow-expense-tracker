import { useEffect, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { logoutUser } from '../../store/slices/authSlice.js';
import { openCreateTransactionModal, setMobileDrawerOpen, showToast } from '../../store/slices/uiSlice.js';
import { ConfirmDialog } from '../transactions/ConfirmDialog.jsx';
import { TransactionDetailModal } from '../transactions/TransactionDetailModal.jsx';
import { TransactionFormModal } from '../transactions/TransactionFormModal.jsx';
import { useSubscriptionTimer } from '../../utils/subscriptionTimer.js';
import { BrandLogo } from './BrandLogo.jsx';
import { NavIcon } from './NavIcon.jsx';
import { ProfileAvatar } from '../common/ProfileAvatar.jsx';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Home', icon: 'home' },
  { to: '/transactions', label: 'Transactions', icon: 'transactions' },
  { to: '/reports', label: 'Spending Reports', icon: 'reports' },
  { to: '/budgets', label: 'Budgets (Pro)', icon: 'budget' },
  { to: '/savings-goals', label: 'Savings Goals (Pro)', icon: 'goals' },
  { to: '/insights', label: 'AI Money Guide', icon: 'guide' },
  { to: '/settings', label: 'My Account', icon: 'account' },
  { to: '/payments', label: 'Payment History', icon: 'payments' },
  ...(import.meta.env.DEV ? [{ to: '/internal-chat', label: 'Internal Chat (Dev)', icon: 'guide' }] : []),
];
const MOBILE_ITEMS = [NAV_ITEMS[0], NAV_ITEMS[1], { ...NAV_ITEMS[2], label: 'Reports' }, { ...NAV_ITEMS[4], label: 'Goals' }];
const PAGE_TITLES = {
  '/dashboard': 'Home', '/transactions': 'Transactions', '/reports': 'Spending Reports', '/budgets': 'Budgets', '/savings-goals': 'Savings Goals', '/payments': 'Payment History',
  '/insights': 'AI Money Guide', '/settings': 'My Account', '/upgrade': 'Upgrade to Pro', '/upgrade/checkout': 'Checkout',
  '/internal-chat': 'Internal Chat (Dev)',
};
const linkClass = ({ isActive }) => [
  'flex min-h-11 items-center gap-3 rounded-xl px-3.5 py-2.5 font-label text-label-lg transition-colors duration-state-change',
  isActive ? 'bg-primary-container text-on-primary-container' : 'text-on-surface-variant hover:bg-surface-subtle hover:text-on-surface',
].join(' ');

function NavigationLinks({ onNavigate }) {
  return NAV_ITEMS.map(item => (
    <NavLink key={item.to} to={item.to} className={linkClass} onClick={onNavigate}>
      <NavIcon name={item.icon} />
      <span>{item.label}</span>
    </NavLink>
  ));
}

export function AppLayout() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const user = useSelector(state => state.auth.user);
  const isMobileDrawerOpen = useSelector(state => state.ui.isMobileDrawerOpen);
  const drawerRef = useRef(null);
  const triggerRef = useRef(null);
  const timer = useSubscriptionTimer(user?.proExpiresAt, Boolean(user?.isPro));
  const daysLabel = timer.hasExpiry ? timer.shortLabel : user?.daysRemaining ? `${user.daysRemaining}d left` : '30d left';
  const closeDrawer = () => dispatch(setMobileDrawerOpen(false));

  useEffect(() => { dispatch(setMobileDrawerOpen(false)); }, [location.pathname, dispatch]);

  useEffect(() => {
    if (!isMobileDrawerOpen) return undefined;
    const drawer = drawerRef.current;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    drawer?.querySelector('button')?.focus();
    const onKeyDown = event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        dispatch(setMobileDrawerOpen(false));
      }
      if (event.key !== 'Tab' || !drawer) return;
      const items = [...drawer.querySelectorAll('a[href], button:not([disabled])')];
      if (!items.length) return;
      const first = items[0], last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    const desktop = window.matchMedia?.('(min-width: 1024px)');
    const onResize = () => { if (desktop?.matches) dispatch(setMobileDrawerOpen(false)); };
    window.addEventListener('keydown', onKeyDown);
    desktop?.addEventListener?.('change', onResize);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
      desktop?.removeEventListener?.('change', onResize);
      triggerRef.current?.focus();
    };
  }, [isMobileDrawerOpen, dispatch]);

  const handleLogout = async () => {
    const result = await dispatch(logoutUser());
    if (!logoutUser.fulfilled.match(result)) {
      dispatch(showToast({ type: 'error', message: 'Logout failed. Your session may still be active. Please retry.' }));
      return;
    }
    closeDrawer();
    dispatch(showToast({ type: 'info', message: 'You have been logged out.' }));
    navigate('/login', { replace: true });
  };
  const upgradeLabel = user?.isPro ? 'RupeeFlow Pro' : user?.isProExpired ? 'Pro Expired · Renew' : 'Upgrade to Pro';
  const accountActions = <>
    <NavLink to="/upgrade" className={linkClass} onClick={closeDrawer}>
      <NavIcon name="premium" /><span>{upgradeLabel}</span>
      {user?.isPro && <span className="ml-auto text-label-sm">{daysLabel}</span>}
    </NavLink>
    <button type="button" onClick={handleLogout}
      className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-on-surface-variant font-label text-label-lg hover:bg-expense-container hover:text-on-expense-container">
      <NavIcon name="logout" /> Log out
    </button>
  </>;

  return (
    <div className="min-h-screen bg-surface text-on-surface">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-surface-card focus:p-3">Skip to content</a>
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-20 lg:flex lg:w-64 lg:flex-col bg-surface-card border-r border-outline-variant">
        <div className="px-6 py-6 border-b border-outline-variant">
          <Link to="/dashboard" className="inline-flex rounded-xl"><BrandLogo /></Link>
        </div>
        <nav aria-label="Main navigation" className="flex flex-1 flex-col gap-1 overflow-y-auto p-4">
          <p className="px-3.5 pb-2 pt-2 font-label text-label-md text-on-surface-variant">Workspace</p>
          <NavigationLinks />
        </nav>
        <div className="border-t border-outline-variant p-4 flex flex-col gap-1">{accountActions}</div>
      </aside>

      {isMobileDrawerOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div aria-hidden="true" className="absolute inset-0 bg-on-surface/50" onClick={closeDrawer} />
          <div ref={drawerRef} id="mobile-navigation" role="dialog" aria-modal="true" aria-label="More navigation"
            className="relative flex h-full w-72 max-w-[85vw] flex-col overflow-y-auto bg-surface-card p-4 shadow-xl">
            <div className="flex items-center justify-between gap-2 border-b border-outline-variant pb-4">
              <BrandLogo />
              <button type="button" aria-label="Close navigation" onClick={closeDrawer}
                className="grid h-11 w-11 place-items-center rounded-xl text-on-surface-variant hover:bg-surface-subtle"><NavIcon name="close" /></button>
            </div>
            <nav aria-label="Mobile drawer navigation" className="flex flex-col gap-1 py-4"><NavigationLinks onNavigate={closeDrawer} /></nav>
            <div className="mt-auto border-t border-outline-variant pt-3 flex flex-col gap-1">
              <button type="button" className="flex min-h-11 items-center gap-3 rounded-xl px-3.5 font-label text-label-lg text-on-surface-variant hover:bg-surface-subtle"
                onClick={() => { closeDrawer(); dispatch(openCreateTransactionModal('income')); }}>
                <NavIcon name="plus" /> Add Income
              </button>
              {accountActions}
            </div>
          </div>
        </div>
      )}

      <div className="flex min-h-screen flex-col lg:pl-64">
        <header className="app-shell-header sticky top-0 z-10 flex min-h-[72px] items-center justify-between gap-3 border-b border-outline-variant bg-surface-card px-4 py-3 sm:px-6 lg:px-8">
          <h1 className="min-w-0 flex-1 break-words font-headline text-title-md leading-tight text-on-surface sm:flex-none sm:truncate sm:text-headline-md">{PAGE_TITLES[location.pathname] || 'RupeeFlow'}</h1>
          <div className="flex shrink-0 items-center gap-2">
            {location.pathname === '/payments' && (
              <Link to="/upgrade" className="hidden sm:inline-flex min-h-11 items-center rounded-xl bg-primary-container px-3 font-label text-label-lg text-on-primary-container hover:bg-surface-subtle">
                Renew Plan
              </Link>
            )}
            {user?.isProExpired && (
              <Link to="/upgrade" className="hidden sm:inline-flex rounded-full bg-primary-container px-3 py-1 font-label text-label-md text-on-primary-container">
                Pro Expired · Renew
              </Link>
            )}
            <button type="button" onClick={() => dispatch(openCreateTransactionModal('income'))}
              className="hidden sm:inline-flex min-h-11 items-center gap-2 rounded-xl border border-outline-variant bg-surface-card px-3 font-label text-label-lg text-on-surface hover:bg-surface-subtle">
              <NavIcon name="plus" /> Add Income
            </button>
            <button type="button" onClick={() => dispatch(openCreateTransactionModal('expense'))}
              aria-label="Add Expense" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-3 font-label text-label-lg text-on-primary shadow-sm hover:bg-primary-hover">
              <NavIcon name="plus" /><span className="hidden sm:inline">Add Expense</span>
            </button>
            <Link to="/settings" aria-label="Account settings" className="rounded-full">
              <ProfileAvatar user={user} />
            </Link>
          </div>
        </header>
        <main id="main-content" tabIndex={-1} className="app-shell-main mx-auto w-full max-w-7xl flex-1 p-4 pb-[calc(3.5rem+max(0.5rem,env(safe-area-inset-bottom)))] sm:p-6 sm:pb-[calc(3.5rem+max(0.5rem,env(safe-area-inset-bottom)))] lg:p-8 lg:pb-8">
          <Outlet />
        </main>
      </div>

      <TransactionFormModal /><TransactionDetailModal /><ConfirmDialog />
      <nav aria-label="Mobile bottom navigation"
        className="app-shell-mobile-nav fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 gap-1 border-t border-outline-variant bg-surface-card px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] lg:hidden">
        {MOBILE_ITEMS.map(item => (
          <NavLink key={item.to} to={item.to}
            aria-label={item.label === 'Reports' ? 'Spending Reports' : item.label === 'Goals' ? 'Savings Goals' : item.label}
            className={({ isActive }) => `flex min-w-0 min-h-12 flex-col items-center justify-center gap-1 rounded-xl px-0.5 font-label text-[clamp(0.5625rem,2.8vw,0.75rem)] leading-tight ${isActive ? 'bg-primary-container text-on-primary-container' : 'text-on-surface-variant hover:bg-surface-subtle'}`}>
            <NavIcon name={item.icon} /><span>{item.label === 'My Account' ? 'Account' : item.label}</span>
          </NavLink>
        ))}
        <button ref={triggerRef} type="button" aria-label="More navigation" aria-expanded={isMobileDrawerOpen}
          aria-controls={isMobileDrawerOpen ? 'mobile-navigation' : undefined} onClick={() => dispatch(setMobileDrawerOpen(true))}
          className="flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl font-label text-label-sm text-on-surface-variant hover:bg-surface-subtle">
          <NavIcon name="more" /><span>More</span>
        </button>
      </nav>
    </div>
  );
}
