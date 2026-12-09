import { createBrowserRouter } from 'react-router-dom';
import { AppLayout } from '../components/layout/AppLayout.jsx';
import { ProtectedRoute } from '../components/layout/ProtectedRoute.jsx';
import { PublicOnlyRoute } from '../components/layout/PublicOnlyRoute.jsx';
import { DashboardPage } from '../pages/DashboardPage.jsx';
import { LandingPage } from '../pages/LandingPage.jsx';
import { LoginPage } from '../pages/LoginPage.jsx';
import { NotFoundPage } from '../pages/NotFoundPage.jsx';
import { PaymentHistoryPage } from '../pages/PaymentHistoryPage.jsx';
import { RegisterPage } from '../pages/RegisterPage.jsx';
import { SettingsPage } from '../pages/SettingsPage.jsx';
import { TransactionsPage } from '../pages/TransactionsPage.jsx';
import { UpgradeCheckoutPage } from '../pages/UpgradeCheckoutPage.jsx';
import { UpgradePage } from '../pages/UpgradePage.jsx';

export const routeConfig = [
  {
    path: '/',
    element: <LandingPage />,
  },
  {
    element: <PublicOnlyRoute />,
    children: [
      { path: '/login', element: <LoginPage /> },
      { path: '/register', element: <RegisterPage /> },
    ],
  },
  {
    element: <ProtectedRoute />,
    children: [
      {
        element: <AppLayout />,
        children: [
          { path: '/dashboard', element: <DashboardPage /> },
          { path: '/transactions', element: <TransactionsPage /> },
          { path: '/payments', element: <PaymentHistoryPage /> },
          { path: '/settings', element: <SettingsPage /> },
          { path: '/upgrade', element: <UpgradePage /> },
          { path: '/upgrade/checkout', element: <UpgradeCheckoutPage /> },
        ],
      },
    ],
  },
  {
    path: '*',
    element: <NotFoundPage />,
  },
];

export const router = createBrowserRouter(routeConfig);
