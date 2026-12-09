import { useSelector } from 'react-redux';
import { Navigate, Outlet } from 'react-router-dom';
import { PageLoader } from '../common/PageLoader.jsx';

export function PublicOnlyRoute() {
  const { isAuthenticated, authStatus } = useSelector((state) => state.auth);

  if (authStatus === 'idle' || authStatus === 'checking') {
    return <PageLoader />;
  }

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  return <Outlet />;
}
