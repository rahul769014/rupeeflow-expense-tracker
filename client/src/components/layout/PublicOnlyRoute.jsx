import { useSelector } from 'react-redux';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { PageLoader } from '../common/PageLoader.jsx';

export function PublicOnlyRoute() {
  const { isAuthenticated, authStatus, user } = useSelector((state) => state.auth);
  const { pathname } = useLocation();

  if (authStatus === 'idle' || authStatus === 'checking') {
    return <PageLoader />;
  }

  if (isAuthenticated && !(user?.isDemoSession && pathname === '/register')) {
    return <Navigate to="/dashboard" replace />;
  }

  return <Outlet />;
}
