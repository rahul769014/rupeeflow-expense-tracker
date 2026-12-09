export function Skeleton({ className = '' }) {
  return (
    <div
      aria-hidden="true"
      className={['animate-pulse rounded bg-surface-subtle', className].filter(Boolean).join(' ')}
    />
  );
}
