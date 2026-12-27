import { HiddenChart } from '../common/MoneyAmount.jsx';
import {
  formatCompactInrFromPaise,
  formatInrFromPaise,
} from '../../utils/formatCurrency.js';
import { EmptyState } from '../common/EmptyState.jsx';
import { Skeleton } from '../common/Skeleton.jsx';

function computeChartCeilingPaise(series) {
  let maxPaise = 0;
  for (const item of series) {
    if (item.incomePaise > maxPaise) maxPaise = item.incomePaise;
    if (item.expensesPaise > maxPaise) maxPaise = item.expensesPaise;
  }
  if (maxPaise <= 0) return 0;

  // Round ceiling up to a clean 4-step multiple (in rupees -> paise)
  const maxRupees = Math.ceil(maxPaise / 100);
  const magnitude = Math.pow(10, Math.max(2, Math.floor(Math.log10(maxRupees)) - 1));
  const stepRupees = Math.ceil(maxRupees / 4 / magnitude) * magnitude;
  return Math.max(400, stepRupees * 4) * 100;
}

export function MonthlyCashFlowChart({ data = [], loading, amountsVisible = true }) {
  if (!amountsVisible) return (
    <section aria-label="Monthly Cash Flow" className="rounded-2xl border border-outline-variant bg-surface-card p-4 shadow-card sm:p-6">
      <h2 className="mb-3 font-headline text-title-lg text-on-surface">Monthly Cash Flow</h2><HiddenChart />
    </section>
  );
  const ceilingPaise = computeChartCeilingPaise(data);
  const hasAnyData = data.length > 0 && ceilingPaise > 0;

  const yTicks = hasAnyData
    ? [1, 0.75, 0.5, 0.25, 0].map((ratio) => formatCompactInrFromPaise(ceilingPaise * ratio))
    : [];

  return (
    <section
      aria-label="Monthly Cash Flow"
      className="bg-surface-card rounded-md border border-outline-variant p-6 shadow-sm flex flex-col gap-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-headline text-title-lg text-on-surface">Monthly Cash Flow</h2>
          <p className="font-body text-body-sm text-on-surface-variant">
            Income vs. Expenses across the last 6 months (₹)
          </p>
        </div>
        <div className="flex items-center gap-5">
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-sm bg-income inline-block" aria-hidden="true" />
            <span className="font-label text-label-md text-on-surface-variant">Income</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-sm bg-expense inline-block" aria-hidden="true" />
            <span className="font-label text-label-md text-on-surface-variant">Expenses</span>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="h-52 flex items-end gap-4 pt-2">
          {[0, 1, 2, 3, 4, 5].map((idx) => (
            <div key={idx} className="flex-1 flex items-end justify-center gap-1.5 h-44">
              <Skeleton className="w-4 sm:w-5 h-28" />
              <Skeleton className="w-4 sm:w-5 h-16" />
            </div>
          ))}
        </div>
      ) : !hasAnyData ? (
        <EmptyState
          icon="bar_chart"
          title="No cash flow data yet"
          description="Record income or expenses to compare your monthly inflow and outflow."
        />
      ) : (
        <div className="flex gap-4 items-end pt-2">
          {/* Y-Axis Labels */}
          <div className="hidden sm:flex flex-col justify-between h-52 text-right pr-2 pb-6 shrink-0">
            {yTicks.map((tickLabel, index) => (
              <span
                key={`${tickLabel}-${index}`}
                className="font-body text-body-sm text-on-surface-variant tabular-nums"
              >
                {tickLabel}
              </span>
            ))}
          </div>

          {/* Chart Grid & Grouped Bars */}
          <div className="flex-1 grid grid-cols-6 gap-2 sm:gap-6 items-end h-52 border-b border-outline-variant relative">
            {data.map((monthEntry, idx) => {
              const incomePct =
                monthEntry.incomePaise > 0
                  ? Math.max(3, Math.round((monthEntry.incomePaise / ceilingPaise) * 100))
                  : 0;
              const expensePct =
                monthEntry.expensesPaise > 0
                  ? Math.max(3, Math.round((monthEntry.expensesPaise / ceilingPaise) * 100))
                  : 0;
              const isLatest = idx === data.length - 1;
              const incomeLabel = `${monthEntry.label} Income: ${formatInrFromPaise(monthEntry.incomePaise)}`;
              const expenseLabel = `${monthEntry.label} Expenses: ${formatInrFromPaise(monthEntry.expensesPaise)}`;

              return (
                <div
                  key={monthEntry.month}
                  className="flex flex-col items-center gap-2 h-full justify-end"
                >
                  <div className="flex items-end gap-1.5 w-full justify-center h-44">
                    <div
                      role="img"
                      aria-label={incomeLabel}
                      title={incomeLabel}
                      className="w-3.5 sm:w-5 bg-income rounded-t-sm transition-all duration-surface-enter"
                      style={{ height: `${incomePct}%` }}
                    />
                    <div
                      role="img"
                      aria-label={expenseLabel}
                      title={expenseLabel}
                      className="w-3.5 sm:w-5 bg-expense rounded-t-sm transition-all duration-surface-enter"
                      style={{ height: `${expensePct}%` }}
                    />
                  </div>
                  <span
                    className={[
                      'font-label text-label-md py-1.5',
                      isLatest ? 'text-on-surface font-semibold' : 'text-on-surface-variant',
                    ].join(' ')}
                  >
                    {monthEntry.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
