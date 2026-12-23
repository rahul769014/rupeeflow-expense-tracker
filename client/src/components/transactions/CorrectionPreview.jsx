import { formatInrFromPaise } from '../../utils/formatCurrency.js';
import { formatDisplayDate } from '../../utils/formatDate.js';

export function signedImpact(type, paise) {
  return type === 'income' ? paise : -paise;
}

export function CorrectionPreview({ before, after, categories }) {
  const categoryName = id => categories.find(category => category.id === String(id))?.name || 'Category';
  const rows = [
    ['Type', value => value.type],
    ['Title', value => value.title || 'Not specified'],
    ['Amount', value => formatInrFromPaise(value.amountPaise, { type: value.type })],
    ['Category', value => categoryName(value.categoryId)],
    ['Date', value => formatDisplayDate(value.date)],
    ['Payment method', value => value.paymentMethod || 'Not specified'],
    ['Note', value => value.note || 'Not specified'],
  ];
  const changedRows = rows.filter(([, display]) => display(before) !== display(after));
  const impact = signedImpact(after.type, after.amountPaise) - signedImpact(before.type, before.amountPaise);
  return <div className="space-y-4 p-4 sm:p-6">
    <p className="font-body text-body-md text-on-surface-variant">Review the changed values before saving.</p>
    <div className="space-y-3">
      {!changedRows.length && <p>No values changed.</p>}
      {changedRows.map(([label, display]) => <div key={label} className="grid grid-cols-2 gap-2 rounded-xl border border-outline-variant p-3">
        <p className="col-span-2 font-label text-label-md text-on-surface-variant">{label}</p>
        <div className="min-w-0 break-words"><span className="block text-body-sm text-on-surface-variant">Previous</span>{display(before)}</div>
        <div className="min-w-0 break-words"><span className="block text-body-sm text-on-surface-variant">Corrected</span>{display(after)}</div>
      </div>)}
    </div>
    <p className="rounded-xl bg-primary-container p-3 text-on-primary-container">
      <strong>Change to overall balance</strong> · {formatInrFromPaise(impact, { signed: true })}
    </p>
    {String(before.date).slice(0, 7) !== String(after.date).slice(0, 7) &&
      <p className="text-body-sm text-on-surface-variant">The transaction also moves between monthly totals.</p>}
  </div>;
}
