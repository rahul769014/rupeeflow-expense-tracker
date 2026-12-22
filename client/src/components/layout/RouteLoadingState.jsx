export function RouteLoadingState() {
  return (
    <div role="status" aria-live="polite" className="flex min-h-48 items-center justify-center gap-3 p-6 text-on-surface-variant">
      <span className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent" aria-hidden="true" />
      <span className="font-body text-body-md">Loading page…</span>
    </div>
  );
}
