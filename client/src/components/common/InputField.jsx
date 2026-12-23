import { useId } from 'react';

export function InputField({
  label,
  optional = false,
  error,
  rightElement,
  className = '',
  id: providedId,
  ...inputProps
}) {
  const generatedId = useId();
  const inputId = providedId || generatedId;
  const errorId = `${inputId}-error`;

  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label htmlFor={inputId} className="font-label text-label-lg text-on-surface">
          {label}{' '}
          {optional && <span className="text-on-surface-variant font-normal">(Optional)</span>}
        </label>
      )}
      <div className="relative flex items-center">
        <input
          id={inputId}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          className={[
            'w-full min-h-11 rounded-xl border bg-surface-card px-3.5 py-2.5 font-body text-body-md text-on-surface placeholder:text-on-surface-variant transition-colors duration-state-change',
            'focus:outline-none focus:ring-2',
            error
              ? 'border-expense focus:border-expense focus:ring-expense/20'
              : 'border-outline-variant focus:border-primary focus:ring-primary/20',
            rightElement ? 'pr-16' : '',
            inputProps.disabled ? 'bg-surface-subtle text-on-surface-variant cursor-not-allowed' : '',
            className,
          ]
            .filter(Boolean)
            .join(' ')}
          {...inputProps}
        />
        {rightElement && <div className="absolute right-2.5 flex items-center">{rightElement}</div>}
      </div>
      {error && (
        <p id={errorId} role="alert" className="font-body text-body-sm text-on-expense-container">
          {error}
        </p>
      )}
    </div>
  );
}
