const VARIANT_CLASSES = {
  primary:
    'bg-primary text-on-primary hover:bg-primary-hover shadow-sm border border-transparent',
  secondary:
    'bg-surface-card text-on-surface border border-outline-variant hover:bg-surface-subtle',
  danger:
    'bg-expense-container text-on-expense-container border border-expense/30 hover:bg-on-expense-container hover:text-on-primary',
};

const SIZE_CLASSES = {
  sm: 'px-3 py-1.5 text-label-md',
  md: 'min-h-11 px-4 py-2.5 text-label-lg',
  lg: 'px-5 py-3 text-label-lg',
};

export function Button({
  type = 'button',
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  loading = false,
  disabled = false,
  className = '',
  children,
  ...rest
}) {
  const isDisabled = disabled || loading;

  return (
    <button
      type={type}
      disabled={isDisabled}
      className={[
        'inline-flex items-center justify-center gap-2 rounded-xl font-label transition-colors duration-state-change ease-state-change',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2',
        isDisabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer',
        fullWidth ? 'w-full' : '',
        VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary,
        SIZE_CLASSES[size] || SIZE_CLASSES.md,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...rest}
    >
      {loading && (
        <span
          className="inline-block w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin"
          aria-hidden="true"
        />
      )}
      {children}
    </button>
  );
}
