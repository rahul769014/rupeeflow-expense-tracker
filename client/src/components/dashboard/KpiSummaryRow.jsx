import { formatYearMonthLabel } from '../../utils/formatDate.js';
import { Skeleton } from '../common/Skeleton.jsx';
import { MoneyAmount } from '../common/MoneyAmount.jsx';

const CARDS = [
  { key: 'netPaise', title: 'Money Left', icon: 'account_balance_wallet', hero: true, description: 'Received minus spent' },
  { key: 'incomePaise', title: 'Money Received', icon: 'south_west', tone: 'income', description: 'Income this month' },
  { key: 'expensesPaise', title: 'Money Spent', icon: 'north_east', tone: 'expense', description: 'Expenses this month' },
];

export function KpiSummaryRow({ monthlySummary, loading, amountsVisible = true }) {
  const month = formatYearMonthLabel(monthlySummary?.month);
  return (
    <section aria-label="Financial summary" aria-busy={loading} className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-[1.25fr_1fr_1fr]">
      {CARDS.map(card => {
        const tone = card.hero ? 'bg-primary text-white border-primary' : card.tone === 'income'
          ? 'bg-income-container text-on-income-container border-income/30' : 'bg-expense-container text-on-expense-container border-expense/30';
        return (
          <article key={card.key} className={`min-w-0 rounded-2xl border p-4 shadow-card sm:p-5 ${card.hero ? 'col-span-2 lg:col-span-1' : ''} ${tone}`}>
            {loading ? <div aria-hidden="true" className="space-y-3">
              <Skeleton className="h-4 w-24" /><Skeleton className="h-8 w-32 max-w-full" /><Skeleton className="h-3 w-20" />
            </div> : <>
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-label text-label-lg">{card.title}</h3>
                <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${card.hero ? 'bg-white/20' : 'bg-white/70'}`} aria-hidden="true">
                  <span className="material-symbols-outlined text-title-md">{card.icon}</span>
                </span>
              </div>
              <p className={`mt-3 break-words font-headline tabular-nums ${card.hero ? 'text-display-lg-mobile sm:text-display-lg' : 'text-title-lg sm:text-headline-md'}`}>
                <MoneyAmount paise={monthlySummary?.[card.key] ?? 0} visible={amountsVisible} />
              </p>
              <p className={`mt-2 font-body text-body-sm ${card.hero ? 'text-white/90' : ''}`}>{card.description} · {month}</p>
            </>}
          </article>
        );
      })}
      {loading && <span role="status" className="sr-only">Loading financial summary</span>}
    </section>
  );
}
