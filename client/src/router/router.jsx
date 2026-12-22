import { lazy, Suspense } from 'react';
import { createBrowserRouter } from 'react-router-dom';
import { AppLayout } from '../components/layout/AppLayout.jsx';
import { ProtectedRoute } from '../components/layout/ProtectedRoute.jsx';
import { PublicOnlyRoute } from '../components/layout/PublicOnlyRoute.jsx';
import { RouteLoadingState } from '../components/layout/RouteLoadingState.jsx';

const LandingPage = lazy(() => import('../pages/LandingPage.jsx').then(module => ({ default: module.LandingPage })));
const LoginPage = lazy(() => import('../pages/LoginPage.jsx').then(module => ({ default: module.LoginPage })));
const RegisterPage = lazy(() => import('../pages/RegisterPage.jsx').then(module => ({ default: module.RegisterPage })));
const DashboardPage = lazy(() => import('../pages/DashboardPage.jsx').then(module => ({ default: module.DashboardPage })));
const SpendingReportsPage = lazy(() => import('../pages/SpendingReportsPage.jsx').then(module => ({ default: module.SpendingReportsPage })));
const BudgetsPage = lazy(() => import('../pages/BudgetsPage.jsx').then(module => ({ default: module.BudgetsPage })));
const SavingsGoalsPage = lazy(() => import('../pages/SavingsGoalsPage.jsx').then(module => ({ default: module.SavingsGoalsPage })));
const MoneyGuidePage = lazy(() => import('../pages/MoneyGuidePage.jsx').then(module => ({ default: module.MoneyGuidePage })));
const InternalMoneyGuideChatPage = lazy(() => import('../pages/InternalMoneyGuideChatPage.jsx').then(module => ({ default: module.InternalMoneyGuideChatPage })));
const TransactionsPage = lazy(() => import('../pages/TransactionsPage.jsx').then(module => ({ default: module.TransactionsPage })));
const PaymentHistoryPage = lazy(() => import('../pages/PaymentHistoryPage.jsx').then(module => ({ default: module.PaymentHistoryPage })));
const SettingsPage = lazy(() => import('../pages/SettingsPage.jsx').then(module => ({ default: module.SettingsPage })));
const UpgradePage = lazy(() => import('../pages/UpgradePage.jsx').then(module => ({ default: module.UpgradePage })));
const UpgradeCheckoutPage = lazy(() => import('../pages/UpgradeCheckoutPage.jsx').then(module => ({ default: module.UpgradeCheckoutPage })));
const NotFoundPage = lazy(() => import('../pages/NotFoundPage.jsx').then(module => ({ default: module.NotFoundPage })));

function loadRoute(Component) {
  return (
    <Suspense fallback={<RouteLoadingState />}>
      <Component />
    </Suspense>
  );
}

export const routeConfig = [
  {
    path: '/',
    element: loadRoute(LandingPage),
  },
  {
    element: <PublicOnlyRoute />,
    children: [
      { path: '/login', element: loadRoute(LoginPage) },
      { path: '/register', element: loadRoute(RegisterPage) },
    ],
  },
  {
    element: <ProtectedRoute />,
    children: [
      {
        element: <AppLayout />,
        children: [
          { path: '/dashboard', element: loadRoute(DashboardPage) },
          { path: '/reports', element: loadRoute(SpendingReportsPage) },
          { path: '/budgets', element: loadRoute(BudgetsPage) },
          { path: '/savings-goals', element: loadRoute(SavingsGoalsPage) },
          { path: '/insights', element: loadRoute(MoneyGuidePage) },
          ...(import.meta.env.DEV ? [{ path: '/internal-chat', element: loadRoute(InternalMoneyGuideChatPage) }] : []),
          { path: '/transactions', element: loadRoute(TransactionsPage) },
          { path: '/payments', element: loadRoute(PaymentHistoryPage) },
          { path: '/settings', element: loadRoute(SettingsPage) },
          { path: '/upgrade', element: loadRoute(UpgradePage) },
          { path: '/upgrade/checkout', element: loadRoute(UpgradeCheckoutPage) },
        ],
      },
    ],
  },
  {
    path: '*',
    element: loadRoute(NotFoundPage),
  },
];

export const router = createBrowserRouter(routeConfig);
