import { useEffect } from 'react';
import { useDispatch } from 'react-redux';
import { RouterProvider } from 'react-router-dom';
import { Toast } from './components/common/Toast.jsx';
import { router } from './router/router.jsx';
import { ensureCsrfToken } from './services/apiClient.js';
import { fetchCurrentUser } from './store/slices/authSlice.js';

function App() {
  const dispatch = useDispatch();

  useEffect(() => {
    ensureCsrfToken().catch(() => {
      // CSRF token will be retried automatically on the first mutation if offline at startup
    });
    dispatch(fetchCurrentUser());
  }, [dispatch]);

  return (
    <>
      <RouterProvider router={router} />
      <Toast />
    </>
  );
}

export default App;
