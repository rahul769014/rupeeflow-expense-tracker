import { getCategoryStyle } from '../../utils/categoryStyles.js';
import { formatInrFromPaise } from '../../utils/formatCurrency.js';
import { formatYearMonthLabel } from '../../utils/formatDate.js';
import { EmptyState } from '../common/EmptyState.jsx';
import { Skeleton } from '../common/Skeleton.jsx';

function buildDonutSegments(items) {
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  let accumulatedPct = 0;

  return items.map((item) => {
    const pct = Math.max(0, Math.min(100, item.percentage || 0));
    const dashLength = (pct / 100) * circumference;
    const dashOffset = -(accumulatedPct / 100) * circumference;
    accumulatedPct += pct;
    const style = getCategoryStyle({ slug: item.slug, type: 'expense' });

    return {
      ...item,
      radius,
      circumference,
      dashLength,
      dashOffset,
      style,
    };
  });
}

export function CategoryBreakdownCard({
  breakdown = [],
  month,
  totalMonthExpensesPaise = 0,
  loading,
}) {
  const monthLabel = formatYearMonthLabel(month) || 'This Month';
  const segments = buildDonutSegments(breakdown);

  return (
    <section
      aria-label="Category Expense Breakdown"
      className="xl:col-span-1 flex flex-col gap-4"
    >
      <div className="flex items-center justify-between">
        <h2 className="font-headline text-title-lg text-on-surface">
          Category Breakdown
        </h2>
        <span className="font-label text-label-md text-primary">{monthLabel}</span>
      </div>

      {loading ? (
        <div className="bg-surface-card rounded-md border border-outline-variant p-6 shadow-sm flex flex-col gap-4">
          <div className="flex justify-center py-2">
            <Skeleton className="w-36 h-36 rounded-full" />
          </div>
          {[0, 1, 2].map((idx) => (
            <Skeleton key={idx} className="h-14 w-full" />
          ))}
        </div>
      ) : breakdown.length === 0 ? (
        <div className="bg-surface-card rounded-md border border-outline-variant shadow-sm">
          <EmptyState
            icon="donut_large"
            title="No expenses this month"
            description={`No expense entries recorded for ${monthLabel} yet.`}
          />
        </div>
      ) : (
        <div className="bg-surface-card rounded-md border border-outline-variant p-6 shadow-sm flex flex-col gap-5">
          {/* SVG Donut Overview */}
          <div className="flex flex-col items-center justify-center">
            <div className="relative w-36 h-36 flex items-center justify-center">
              <svg
                viewBox="0 0 136 136"
                className="w-full h-full -rotate-90"
                role="img"
                aria-label={`Expense breakdown for ${monthLabel}: ${formatInrFromPaise(totalMonthExpensesPaise)} total`}
              >
                <circle
                  cx="68"
                  cy="68"
                  r="52"
                  fill="none"
                  stroke="#F3F1EA"
                  strokeWidth="16"
                />
                {segments.map((seg) => (
                  <circle
                    key={seg.categoryId}
                    cx="68"
                    cy="68"
                    r={seg.radius}
                    fill="none"
                    stroke={seg.style.chartColor}
                    strokeWidth="16"
                    strokeDasharray={`${seg.dashLength} ${seg.circumference}`}
                    strokeDashoffset={seg.dashOffset}
                  >
                    <title>
                      {seg.name}: {formatInrFromPaise(seg.totalPaise)} ({seg.percentage}%)
                    </title>
                  </circle>
                ))}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3">
                <span className="font-body text-label-sm text-on-surface-variant">Spent</span>
                <span className="font-headline text-title-md text-on-surface tabular-nums">
                  {formatInrFromPaise(totalMonthExpensesPaise)}
                </span>
              </div>
            </div>
          </div>

          {/* Ranked Category List */}
          <div className="flex flex-col gap-4">
            {segments.map((item) => (
              <article
                key={item.categoryId}
                className="flex flex-col gap-2 pb-3 last:pb-0 border-b last:border-b-0 border-outline-variant"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={[
                        'w-9 h-9 rounded-full flex items-center justify-center shrink-0',
                        item.style.badgeClass,
                      ].join(' ')}
                    >
                      <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                        {item.style.icon}
                      </span>
                    </span>
                    <div className="min-w-0">
                      <h3 className="font-headline text-body-md font-semibold text-on-surface truncate">
                        {item.name}
                      </h3>
                      <p className="font-body text-body-sm text-on-surface-variant">
                        {item.transactionCount}{' '}
                        {item.transactionCount === 1 ? 'transaction' : 'transactions'}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-headline text-body-md font-semibold text-on-surface tabular-nums">
                      {formatInrFromPaise(item.totalPaise)}
                    </p>
                    <p className="font-label text-label-md text-on-surface-variant tabular-nums">
                      {item.percentage.toFixed(1)}%
                    </p>
                  </div>
                </div>

                <div className="w-full h-2 rounded-full bg-surface-subtle overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-surface-enter"
                    style={{
                      width: `${Math.min(100, Math.max(2, item.percentage))}%`,
                      backgroundColor: item.style.chartColor,
                    }}
                  />
                </div>
              </article>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
