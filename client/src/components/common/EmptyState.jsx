import { Button } from './Button.jsx';

export function EmptyState({
  icon = 'receipt_long',
  title,
  description,
  actionLabel,
  onAction,
}) {
  return (
    <div className="py-10 px-6 flex flex-col items-center justify-center text-center gap-3">
      <span className="w-12 h-12 rounded-full bg-surface-subtle text-on-surface-variant flex items-center justify-center">
        <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
          {icon}
        </span>
      </span>
      <div className="flex flex-col gap-1 max-w-sm">
        <h3 className="font-headline text-title-md text-on-surface">{title}</h3>
        {description && (
          <p className="font-body text-body-sm text-on-surface-variant">{description}</p>
        )}
      </div>
      {actionLabel && onAction && (
        <div className="pt-1">
          <Button variant="secondary" size="sm" onClick={onAction}>
            {actionLabel}
          </Button>
        </div>
      )}
    </div>
  );
}
