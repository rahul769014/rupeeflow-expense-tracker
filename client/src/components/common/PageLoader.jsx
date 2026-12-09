export function PageLoader({ label = 'Loading RupeeFlow...' }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="min-h-screen bg-surface text-on-surface flex flex-col items-center justify-center gap-3 p-6"
    >
      <div className="w-10 h-10 rounded bg-primary text-on-primary flex items-center justify-center shadow-sm">
        <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
          account_balance_wallet
        </span>
      </div>
      <div className="flex items-center gap-2 text-on-surface-variant font-body text-body-md">
        <span
          className="inline-block w-4 h-4 border-2 border-primary border-t-transparent rounded-full animate-spin"
          aria-hidden="true"
        />
        <span>{label}</span>
      </div>
    </div>
  );
}
