import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { Button } from '../components/common/Button.jsx';
import { StatusBanner } from '../components/common/StatusBanner.jsx';
import { CategoryBreakdownCard } from '../components/dashboard/CategoryBreakdownCard.jsx';
import { KpiSummaryRow } from '../components/dashboard/KpiSummaryRow.jsx';
import { MonthlyCashFlowChart } from '../components/dashboard/MonthlyCashFlowChart.jsx';
import { RecentTransactionsCard } from '../components/dashboard/RecentTransactionsCard.jsx';
import { fetchCategories } from '../store/slices/categorySlice.js';
import { fetchDashboardData, setDashboardMonth } from '../store/slices/dashboardSlice.js';
import { getCurrentYearMonth } from '../utils/formatDate.js';

export function DashboardPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const user = useSelector((state) => state.auth.user);
  const categories = useSelector((state) => state.categories.items);
  const categoriesLoaded = useSelector((state) => state.categories.loaded);
  const {
    overall,
    monthlySummary,
    monthlyCashFlow,
    categoryExpenseBreakdown,
    recentTransactions,
    selectedMonth,
    loading,
    loaded,
    error,
  } = useSelector((state) => state.dashboard);

  const firstName = user?.name?.trim().split(/\s+/)[0] || 'there';
  const activeMonth = selectedMonth || monthlySummary?.month || getCurrentYearMonth();

  useEffect(() => {
    if (!categoriesLoaded) {
      dispatch(fetchCategories());
    }
  }, [categoriesLoaded, dispatch]);

  useEffect(() => {
    dispatch(fetchDashboardData(selectedMonth ? { month: selectedMonth } : undefined));
  }, [selectedMonth, dispatch]);

  const showInitialSkeleton = loading && !loaded;

  return (
    <div className="flex flex-col gap-4">
      {/* Greeting & Month Selector */}
      <section
        aria-label="Greeting"
        className="flex flex-col sm:flex-row sm:items-end justify-between gap-3"
      >
        <div className="flex flex-col gap-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-headline text-headline-md text-on-surface">Hi, {firstName}</h2>
            {user?.isPro && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-primary-container text-on-primary-container font-label text-label-md">
                Pro
              </span>
            )}
          </div>
          <p className="font-body text-body-sm text-on-surface-variant">
            Here&apos;s what&apos;s happening with your money — let&apos;s manage your expenses.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          {!user?.isPro && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => navigate('/upgrade')}
            >
              Upgrade to Pro (₹199)
            </Button>
          )}
          <label className="flex items-center gap-2">
            <span className="font-label text-label-md text-on-surface-variant">Month</span>
            <input
              type="month"
              aria-label="Dashboard month"
              value={activeMonth}
              onChange={(e) => dispatch(setDashboardMonth(e.target.value))}
              className="rounded border border-outline-variant bg-surface-card px-3 py-1.5 font-body text-body-sm text-on-surface tabular-nums focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </label>
        </div>
      </section>

      {error && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex-1">
            <StatusBanner variant="error" message={error} />
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() =>
              dispatch(fetchDashboardData(selectedMonth ? { month: selectedMonth } : undefined))
            }
          >
            Retry
          </Button>
        </div>
      )}

      {/* Top Row: 3 KPI Summary Cards */}
      <KpiSummaryRow
        overall={overall}
        monthlySummary={monthlySummary}
        loading={showInitialSkeleton}
      />

      {/* 2-Column Asymmetric Workspace Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 items-start">
        <div className="xl:col-span-2 flex flex-col gap-4 min-w-0">
          <MonthlyCashFlowChart data={monthlyCashFlow} loading={showInitialSkeleton} />
          <RecentTransactionsCard
            transactions={recentTransactions}
            categories={categories}
            loading={showInitialSkeleton}
          />
        </div>

        <CategoryBreakdownCard
          breakdown={categoryExpenseBreakdown}
          month={monthlySummary?.month || activeMonth}
          totalMonthExpensesPaise={monthlySummary?.expensesPaise ?? 0}
          loading={showInitialSkeleton}
        />
      </div>
    </div>
  );
}
