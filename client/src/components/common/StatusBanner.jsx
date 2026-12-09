const BANNER_STYLES = {
  error: 'bg-expense-container text-on-expense-container border-expense/30',
  success: 'bg-income-container text-on-income-container border-income/30',
  info: 'bg-surface-subtle text-on-surface border-outline-variant',
};

const BANNER_ICONS = {
  error: 'error_outline',
  success: 'check_circle',
  info: 'info',
};

export function StatusBanner({ variant = 'info', message, className = '' }) {
  if (!message) return null;

  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      className={[
        'rounded border px-3.5 py-2.5 flex items-start gap-2.5 font-body text-body-sm',
        BANNER_STYLES[variant] || BANNER_STYLES.info,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <span className="material-symbols-outlined text-title-md shrink-0 mt-0.5" aria-hidden="true">
        {BANNER_ICONS[variant] || BANNER_ICONS.info}
      </span>
      <span className="flex-1">{message}</span>
    </div>
  );
}
