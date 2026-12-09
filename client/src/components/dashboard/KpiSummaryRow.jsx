import { formatInrFromPaise } from '../../utils/formatCurrency.js';
import { formatYearMonthLabel } from '../../utils/formatDate.js';
import { Skeleton } from '../common/Skeleton.jsx';

function TrendPill({ changePercent, invertSentiment = false }) {
  if (changePercent === null || changePercent === undefined) return null;

  const isPositive = changePercent > 0;
  const isZero = changePercent === 0;
  // For expenses, lower spending (negative %) is positive/favorable, matching Stitch (-4.2% or directional)
  const useIncomeColor = invertSentiment ? changePercent <= 0 : changePercent >= 0;

  const pillClasses = useIncomeColor
    ? 'bg-income-container text-on-income-container'
    : 'bg-expense-container text-on-expense-container';

  const icon = isZero ? 'trending_flat' : isPositive ? 'trending_up' : 'trending_down';
  const sign = isPositive ? '+' : '';

  return (
    <span
      className={[
        'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full shrink-0 min-w-0',
        pillClasses,
      ].join(' ')}
    >
      <span className="material-symbols-outlined text-body-md" aria-hidden="true">
        {icon}
      </span>
      <span className="font-label text-label-md tabular-nums">
        {sign}
        {changePercent.toFixed(1)}%
      </span>
    </span>
  );
}

export function KpiSummaryRow({ overall, monthlySummary, loading }) {
  if (loading) {
    return (
      <section aria-label="Financial summary" className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[0, 1, 2].map((idx) => (
          <div
            key={idx}
            className="bg-surface-card rounded-md border border-outline-variant p-4 shadow-sm flex flex-col gap-3"
          >
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-8 w-36" />
            <Skeleton className="h-3.5 w-44" />
          </div>
        ))}
      </section>
    );
  }

  const monthLabel = formatYearMonthLabel(monthlySummary?.month) || 'this month';
  const prevIncome = monthlySummary?.previousMonth?.incomePaise ?? 0;
  const prevExpenses = monthlySummary?.previousMonth?.expensesPaise ?? 0;

  return (
    <section
      aria-label="Financial summary"
      className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch"
    >
      {/* Total Balance */}
      <article className="bg-surface-card rounded-md border border-outline-variant p-4 shadow-sm flex flex-col justify-between gap-2 h-full min-w-0">
        <header className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-body text-body-sm text-on-surface-variant">Total Balance</h3>
            <p className="font-headline text-headline-lg text-on-surface tabular-nums mt-0.5">
              {formatInrFromPaise(overall?.availableBalancePaise ?? 0)}
            </p>
          </div>
          <span className="w-9 h-9 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              account_balance
            </span>
          </span>
        </header>
        <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
          Net savings for {monthLabel}:{' '}
          <span className="font-medium text-on-surface">
            {formatInrFromPaise(monthlySummary?.netPaise ?? 0, { signed: true })}
          </span>
        </p>
      </article>

      {/* Total Income */}
      <article className="bg-surface-card rounded-md border border-outline-variant p-4 shadow-sm flex flex-col justify-between gap-2 h-full min-w-0">
        <header className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-body text-body-sm text-on-surface-variant">Total Income</h3>
            <p className="font-headline text-headline-lg text-on-surface tabular-nums mt-0.5">
              {formatInrFromPaise(overall?.totalIncomePaise ?? 0)}
            </p>
          </div>
          <TrendPill changePercent={monthlySummary?.incomeChangePercent} />
        </header>
        <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
          {monthlySummary?.incomeChangePercent !== null &&
          monthlySummary?.incomeChangePercent !== undefined
            ? `${monthlySummary.incomeChangePercent >= 0 ? 'Up' : 'Down'} from ${formatInrFromPaise(prevIncome)} last month`
            : `${formatInrFromPaise(monthlySummary?.incomePaise ?? 0)} in ${monthLabel}`}
        </p>
      </article>

      {/* Total Expenses */}
      <article className="bg-surface-card rounded-md border border-outline-variant p-4 shadow-sm flex flex-col justify-between gap-2 h-full min-w-0">
        <header className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-body text-body-sm text-on-surface-variant">Total Expenses</h3>
            <p className="font-headline text-headline-lg text-on-surface tabular-nums mt-0.5">
              {formatInrFromPaise(overall?.totalExpensesPaise ?? 0)}
            </p>
          </div>
          <TrendPill changePercent={monthlySummary?.expenseChangePercent} invertSentiment />
        </header>
        <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
          {monthlySummary?.expenseChangePercent !== null &&
          monthlySummary?.expenseChangePercent !== undefined
            ? `${monthlySummary.expenseChangePercent <= 0 ? 'Down' : 'Up'} from ${formatInrFromPaise(prevExpenses)} last month`
            : `${formatInrFromPaise(monthlySummary?.expensesPaise ?? 0)} in ${monthLabel}`}
        </p>
      </article>
    </section>
  );
}
