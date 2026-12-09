import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { clearToast } from '../../store/slices/uiSlice.js';

const TOAST_STYLES = {
  success: 'bg-income-container text-on-income-container border-income/30',
  error: 'bg-expense-container text-on-expense-container border-expense/30',
  info: 'bg-primary-container text-on-primary-container border-primary/30',
};

export function Toast() {
  const dispatch = useDispatch();
  const toast = useSelector((state) => state.ui.toast);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => {
      dispatch(clearToast());
    }, 4500);
    return () => clearTimeout(timer);
  }, [toast, dispatch]);

  if (!toast || !toast.message) return null;

  return (
    <div className="fixed bottom-20 lg:bottom-6 right-4 sm:right-6 z-50 max-w-sm w-[calc(100%-2rem)]">
      <div
        role="status"
        aria-live="polite"
        className={[
          'rounded-md border px-4 py-3 shadow-md flex items-center justify-between gap-3 font-body text-body-sm',
          TOAST_STYLES[toast.type] || TOAST_STYLES.info,
        ].join(' ')}
      >
        <span>{toast.message}</span>
        <button
          type="button"
          aria-label="Dismiss notification"
          onClick={() => dispatch(clearToast())}
          className="inline-flex items-center justify-center w-7 h-7 rounded hover:bg-on-surface/10 cursor-pointer shrink-0"
        >
          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
            close
          </span>
        </button>
      </div>
    </div>
  );
}
