import { useSelector } from 'react-redux';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { PageLoader } from '../common/PageLoader.jsx';

export function ProtectedRoute() {
  const { isAuthenticated, authStatus } = useSelector((state) => state.auth);
  const location = useLocation();

  if (authStatus === 'idle' || authStatus === 'checking') {
    return <PageLoader />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return <Outlet />;
}
