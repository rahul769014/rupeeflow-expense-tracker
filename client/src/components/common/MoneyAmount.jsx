import { formatInrFromPaise } from '../../utils/formatCurrency.js';

export function MoneyAmount({ paise, visible = true, type, signed = false, className = '' }) {
  return visible
    ? <span className={`tabular-nums ${className}`}>{formatInrFromPaise(paise, { type, signed })}</span>
    : <span className={`tabular-nums ${className}`}><span aria-hidden="true">••••</span><span className="sr-only">Amount hidden</span></span>;
}

export function HiddenChart() {
  return (
    <div className="rounded-xl bg-surface-subtle px-4 py-8 text-center text-on-surface-variant">
      <p className="font-label text-label-lg">Chart hidden</p>
      <p className="mt-1 font-body text-body-sm">Show amounts to view the breakdown.</p>
    </div>
  );
}
