import { getCategoryStyle } from '../../utils/categoryStyles.js';
import { formatYearMonthLabel } from '../../utils/formatDate.js';
import { EmptyState } from '../common/EmptyState.jsx';
import { Skeleton } from '../common/Skeleton.jsx';
import { HiddenChart, MoneyAmount } from '../common/MoneyAmount.jsx';

export function CategoryBreakdownCard({ breakdown = [], month, periodLabel, loading, amountsVisible = true, emptyTitle = 'No spending this month', emptyDescription = 'Expenses you add for this month will appear here.' }) {
  return (
    <section aria-label="Spending by category" aria-busy={loading}
      className="min-w-0 rounded-2xl border border-outline-variant bg-surface-card p-4 shadow-card sm:p-6">
      <header className="mb-5">
        <h2 className="font-headline text-title-lg text-on-surface">Spending by Category</h2>
        <p className="font-body text-body-sm text-on-surface-variant">{periodLabel || formatYearMonthLabel(month)}</p>
      </header>
      {loading ? <div role="status" className="space-y-3"><span className="sr-only">Loading spending categories</span>
        {[0, 1, 2].map(i => <Skeleton key={i} className="h-12 w-full" />)}</div>
      : !amountsVisible ? <HiddenChart />
      : !breakdown.length ? <EmptyState icon="donut_large" title={emptyTitle} description={emptyDescription} />
      : <ul className="space-y-4">
        {breakdown.map(item => {
          const style = getCategoryStyle({ slug: item.slug, type: 'expense' });
          const percentage = Math.max(0, Math.min(100, Number(item.percentage) || 0));
          return <li key={item.categoryId} className="space-y-2">
            <div className="flex items-center gap-3">
              <span aria-hidden="true" className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${style.badgeClass}`}>
                <span className="material-symbols-outlined text-title-md">{style.icon}</span>
              </span>
              <span className="min-w-0 flex-1 font-label text-label-lg text-on-surface">{item.name}</span>
              <span className="text-right font-label text-label-lg text-on-surface"><MoneyAmount paise={item.totalPaise} /></span>
            </div>
            <div className="flex items-center gap-3">
              <div aria-hidden="true" className="h-2 flex-1 overflow-hidden rounded-full bg-surface-subtle">
                <div className="h-full rounded-full bg-primary" style={{ width: `${percentage}%` }} />
              </div>
              <span className="font-label text-label-md tabular-nums text-on-surface-variant">{percentage.toFixed(1)}%</span>
            </div>
          </li>;
        })}
      </ul>}
    </section>
  );
}
