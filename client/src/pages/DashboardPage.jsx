import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Button } from '../components/common/Button.jsx';
import { StatusBanner } from '../components/common/StatusBanner.jsx';
import { CategoryBreakdownCard } from '../components/dashboard/CategoryBreakdownCard.jsx';
import { EyeIcon } from '../components/dashboard/EyeIcon.jsx';
import { KpiSummaryRow } from '../components/dashboard/KpiSummaryRow.jsx';
import { MonthlyCashFlowChart } from '../components/dashboard/MonthlyCashFlowChart.jsx';
import { RecentTransactionsCard } from '../components/dashboard/RecentTransactionsCard.jsx';
import { fetchCategories } from '../store/slices/categorySlice.js';
import { fetchDashboardData, setDashboardMonth } from '../store/slices/dashboardSlice.js';
import { setAmountsVisible } from '../store/slices/uiSlice.js';
import { getCurrentYearMonth } from '../utils/formatDate.js';

const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function DashboardPage() {
  const dispatch = useDispatch();
  const user = useSelector(state => state.auth.user);
  const categories = useSelector(state => state.categories.items);
  const categoriesLoaded = useSelector(state => state.categories.loaded);
  const amountsVisible = useSelector(state => state.ui.amountsVisible !== false);
  const { monthlySummary, monthlyCashFlow, categoryExpenseBreakdown, recentTransactions,
    selectedMonth, loading, loaded, error } = useSelector(state => state.dashboard);
  const activeMonth = selectedMonth || getCurrentYearMonth();
  const ready = loaded && !loading && !error && monthlySummary?.month === activeMonth;
  const showLoading = !ready && !error;
  const firstName = user?.name?.trim().split(/\s+/)[0] || 'there';

  useEffect(() => {
    if (!categoriesLoaded) dispatch(fetchCategories());
  }, [categoriesLoaded, dispatch]);

  useEffect(() => {
    if (!selectedMonth) dispatch(setDashboardMonth(activeMonth));
    else dispatch(fetchDashboardData({ month: selectedMonth }));
  }, [selectedMonth, activeMonth, dispatch]);

  return (
    <div className="flex flex-col gap-5 sm:gap-6">
      <section aria-label="Greeting and month controls" className="flex flex-col gap-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-headline text-headline-lg text-on-surface">Hi, {firstName}</h2>
              {user?.isPro && <span className="rounded-full bg-primary-container px-2.5 py-1 font-label text-label-md text-on-primary-container">Pro</span>}
            </div>
            <p className="font-body text-body-md text-on-surface-variant">Here is your money summary for the selected month.</p>
          </div>
          <button type="button" aria-label={amountsVisible ? 'Hide amounts' : 'Show amounts'}
            aria-pressed={!amountsVisible} onClick={() => dispatch(setAmountsVisible(!amountsVisible))}
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 self-start rounded-xl border border-outline-variant bg-surface-card px-3 font-label text-label-lg text-on-surface hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
            <EyeIcon hidden={!amountsVisible} /> <span>{amountsVisible ? 'Hide amounts' : 'Show amounts'}</span>
          </button>
        </div>
        <div role="group" aria-label="Month selection" className="flex flex-col gap-3 rounded-2xl border border-outline-variant bg-surface-card p-3 sm:flex-row sm:flex-wrap sm:items-end">
          <div className="grid w-full min-w-0 grid-cols-1 gap-3 sm:flex-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
            <label className="flex min-w-0 flex-col gap-1 font-label text-label-md text-on-surface-variant" htmlFor="dashboard-month-list">
              Month
              <select id="dashboard-month-list" aria-label="Dashboard month" className="min-h-11 w-full min-w-0 rounded-xl border border-outline-variant bg-surface-card px-3 text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                value={activeMonth.slice(5)} onChange={e => dispatch(setDashboardMonth(`${activeMonth.slice(0, 4)}-${e.target.value}`))}>
                {monthNames.map((name, index) => <option key={name} value={String(index + 1).padStart(2, '0')}>{name}</option>)}
              </select>
            </label>
            <label className="flex min-w-0 flex-col gap-1 font-label text-label-md text-on-surface-variant" htmlFor="dashboard-year-list">
              Year
              <select id="dashboard-year-list" aria-label="Dashboard year" className="min-h-11 w-full min-w-0 rounded-xl border border-outline-variant bg-surface-card px-3 text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                value={activeMonth.slice(0, 4)} onChange={e => dispatch(setDashboardMonth(`${e.target.value}-${activeMonth.slice(5)}`))}>
                {[...new Set([Number(activeMonth.slice(0, 4)), ...Array.from({ length: 13 }, (_, i) => Number(getCurrentYearMonth().slice(0, 4)) + 2 - i)])]
                  .sort((a, b) => b - a).map(year => <option key={year} value={year}>{year}</option>)}
              </select>
            </label>
            <button type="button" disabled={activeMonth === getCurrentYearMonth()} onClick={() => dispatch(setDashboardMonth(getCurrentYearMonth()))}
              className="min-h-11 w-full rounded-xl border border-outline-variant bg-surface-card px-3 font-label text-label-lg text-primary hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto">
            Reset to current month
            </button>
          </div>
        </div>
      </section>
      <p className="max-w-4xl text-body-sm text-on-surface-variant">
        Home totals include active transactions dated anywhere in the selected UTC month. Spending Reports stop at the current UTC cutoff shown there, so future-dated entries may appear in Home before they appear in report totals.
      </p>
      {error ? <div className="flex flex-wrap items-center gap-3">
        <StatusBanner variant="error" message={error} className="flex-1" />
        <Button variant="secondary" onClick={() => dispatch(fetchDashboardData({ month: activeMonth }))}>Retry</Button>
      </div> : <>
        <KpiSummaryRow monthlySummary={ready ? monthlySummary : null} loading={showLoading} amountsVisible={amountsVisible} />
        <div className="grid min-w-0 grid-cols-1 items-start gap-4 xl:grid-cols-[1.3fr_1fr]">
          <CategoryBreakdownCard breakdown={ready ? categoryExpenseBreakdown : []} month={activeMonth}
            loading={showLoading} amountsVisible={amountsVisible} />
          <RecentTransactionsCard transactions={ready ? recentTransactions : []} categories={categories}
            loading={showLoading} amountsVisible={amountsVisible} onReveal={() => dispatch(setAmountsVisible(true))} />
        </div>
        <MonthlyCashFlowChart data={ready ? monthlyCashFlow : []} loading={showLoading} amountsVisible={amountsVisible} />
      </>}
    </div>
  );
}

