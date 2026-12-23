import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { RouterProvider } from 'react-router-dom';
import { Toast } from './components/common/Toast.jsx';
import { PageLoader } from './components/common/PageLoader.jsx';
import { router } from './router/router.jsx';
import { ensureCsrfToken, setSlowServerHandler } from './services/apiClient.js';
import { fetchCurrentUser } from './store/slices/authSlice.js';
import { setServerWaking } from './store/slices/uiSlice.js';

function App() {
  const dispatch = useDispatch();
  const isServerWaking = useSelector((state) => state.ui.isServerWaking);

  useEffect(() => {
    setSlowServerHandler((waking) => {
      dispatch(setServerWaking(waking));
    });

    ensureCsrfToken().catch(() => {
      // CSRF token will be retried automatically on the first mutation if offline at startup
    });
    dispatch(fetchCurrentUser());

    return () => {
      setSlowServerHandler(null);
      dispatch(setServerWaking(false));
    };
  }, [dispatch]);

  return (
    <>
      {isServerWaking && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2.5 px-4 py-2.5 rounded-full bg-surface-card border border-primary/30 shadow-lg text-on-surface max-w-[calc(100vw-2rem)]"
        >
          <span
            className="w-4 h-4 rounded-full border-2 border-primary border-t-transparent animate-spin shrink-0"
            aria-hidden="true"
          />
          <span className="font-label text-label-md truncate">
            Waking up server, please wait...
          </span>
        </div>
      )}
      <RouterProvider router={router} fallbackElement={<PageLoader label="Loading RupeeFlow…" />} />
      <Toast />
    </>
  );
}

export default App;
