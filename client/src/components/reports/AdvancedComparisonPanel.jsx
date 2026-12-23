import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../common/Button.jsx';
import { Card } from '../common/Card.jsx';
import { StatusBanner } from '../common/StatusBanner.jsx';
import { HiddenChart, MoneyAmount } from '../dashboard/MoneyAmount.jsx';
import { fetchSpendingComparison } from '../../services/reportService.js';
import { formatInrFromPaise } from '../../utils/formatCurrency.js';

const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const inputClass = 'min-h-11 min-w-0 rounded-xl border border-outline-variant bg-surface-card px-3 text-body-md text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary';
const panelClass = 'min-w-0 rounded-2xl border border-outline-variant bg-surface-card p-4 shadow-card sm:p-6';
const DAY = 86400000;
const utcDate = date => new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
const dateInput = date => utcDate(date).toISOString().slice(0, 10);
const moveDate = (value, days) => dateInput(new Date(new Date(`${value}T00:00:00.000Z`).getTime() + days * DAY));
const duration = (start, end) => (new Date(`${end}T00:00:00.000Z`) - new Date(`${start}T00:00:00.000Z`)) / DAY + 1;
const isoLabel = value => new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(value));
const signed = value => `${value > 0 ? '+' : ''}${value}`;
const formatPercent = value => value === null ? null : `${value > 0 ? '+' : ''}${value}%`;
const calendarQuery = (period, year, now) => period === 'month'
  ? { period, year, month: now.getUTCMonth() + 1 } : { period, year };

function makeDefaultCustom(today) {
  const endDate = dateInput(today);
  const startDate = moveDate(endDate, -29);
  const compareEndDate = moveDate(startDate, -1);
  const compareStartDate = moveDate(compareEndDate, -29);
  return { period: 'custom', startDate, endDate, compareStartDate, compareEndDate };
}

function customError(query, today) {
  const values = [query.startDate, query.endDate, query.compareStartDate, query.compareEndDate];
  if (values.some(value => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return true;
    if (Number(value.slice(0, 4)) < 1900 || Number(value.slice(0, 4)) > 9998) return true;
    const date = new Date(`${value}T00:00:00.000Z`);
    return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value;
  }))
    return 'Enter all four comparison dates.';
  const [start, end, compareStart, compareEnd] = values.map(value => new Date(`${value}T00:00:00.000Z`).getTime());
  if (start > end || compareStart > compareEnd) return 'Each period must start on or before its end date.';
  const currentDays = duration(query.startDate, query.endDate);
  const previousDays = duration(query.compareStartDate, query.compareEndDate);
  if (currentDays > 366 || previousDays > 366) return 'Each custom period can be up to 366 days.';
  if (currentDays !== previousDays) return 'Choose periods with the same number of days.';
  if (start <= compareEnd && compareStart <= end) return 'The two comparison periods cannot overlap.';
  const todayMs = utcDate(today).getTime();
  if (end > todayMs || compareEnd > todayMs) return 'Future dates are not available. Choose dates up to today (UTC).';
  return '';
}

function PeriodControls({ query, setQuery, now }) {
  const year = now.getUTCFullYear();
  const yearOptions = Array.from({ length: year - 1899 }, (_, index) => year - index);
  const comparisonErrorText = query.period === 'custom' ? customError(query, now) : '';
  const set = (key, value) => setQuery(previous => ({ ...previous, [key]: value }));
  return <div className="flex flex-col gap-4">
    <div className="flex flex-wrap items-end gap-3">
      <label className="flex flex-col gap-1 font-label text-label-md text-on-surface">Compare by
        <select className={inputClass} value={query.period} onChange={event => {
          const period = event.target.value;
          setQuery(period === 'custom' ? makeDefaultCustom(now) : calendarQuery(period, year, now));
        }}>
          <option value="month">Month</option><option value="year">Year</option><option value="custom">Custom periods</option>
        </select>
      </label>
      {query.period !== 'custom' && <>
        <label className="flex flex-col gap-1 font-label text-label-md text-on-surface">Year
          <select className={inputClass} value={query.year} onChange={event => set('year', Number(event.target.value))}>
            {yearOptions.map(value => <option key={value} value={value}>{value}</option>)}
          </select>
        </label>
        {query.period === 'month' && <label className="flex flex-col gap-1 font-label text-label-md text-on-surface">Month
          <select className={inputClass} value={query.month} onChange={event => set('month', Number(event.target.value))}>
            {MONTHS.slice(0, query.year === year ? now.getUTCMonth() + 1 : 12).map((month, index) => <option key={month} value={index + 1}>{month}</option>)}
          </select>
        </label>}
      </>}
      <Button variant="secondary" onClick={() => setQuery(query.period === 'custom'
        ? makeDefaultCustom(now) : calendarQuery(query.period, year, now))}>Reset comparison</Button>
    </div>
    {query.period === 'custom' && <div className="grid min-w-0 gap-4 sm:grid-cols-2">
      {[['Current period', 'startDate', 'endDate'], ['Compare with', 'compareStartDate', 'compareEndDate']].map(([label, from, to]) => <fieldset key={from} className="grid min-w-0 grid-cols-2 gap-3 rounded-xl border border-outline-variant p-3 sm:p-4">
        <legend className="px-1 font-label text-label-md text-on-surface">{label} · UTC</legend>
        <label className="flex min-w-0 flex-col gap-1 text-label-sm text-on-surface-variant">Start date
          <input type="date" value={query[from]} max={dateInput(now)} onChange={event => set(from, event.target.value)} className={inputClass} />
        </label>
        <label className="flex min-w-0 flex-col gap-1 text-label-sm text-on-surface-variant">End date
          <input type="date" value={query[to]} max={dateInput(now)} onChange={event => set(to, event.target.value)} className={inputClass} />
        </label>
      </fieldset>)}
      {comparisonErrorText && <p className="sm:col-span-2 text-body-sm text-expense" role="alert">{comparisonErrorText}</p>}
      <p className="sm:col-span-2 text-body-sm text-on-surface-variant">Use equal-length, non-overlapping date ranges. Up to 366 days per period.</p>
    </div>}
  </div>;
}

function periodText(period) {
  return `${isoLabel(period.startUtc)} – ${isoLabel(new Date(new Date(period.effectiveCutoffUtc).getTime() - DAY).toISOString())} UTC`;
}

function MoneyDelta({ value, visible = true }) {
  return <MoneyAmount paise={value} visible={visible} signed className={value > 0 ? 'text-income' : value < 0 ? 'text-expense' : ''} />;
}

function SummaryCards({ data }) {
  const rows = [
    { key: 'income', title: 'Income', current: data.current.incomePaise, previous: data.comparison.incomePaise, change: data.changes.income, kind: 'money' },
    { key: 'expenses', title: 'Expenses', current: data.current.expensesPaise, previous: data.comparison.expensesPaise, change: data.changes.expenses, kind: 'money' },
    { key: 'moneyLeft', title: 'Money Left', current: data.current.moneyLeftPaise, previous: data.comparison.moneyLeftPaise, change: data.changes.moneyLeft, kind: 'money' },
    { key: 'savingsRate', title: 'Savings rate', current: data.current.savingsRate, previous: data.comparison.savingsRate, change: data.changes.savingsRate, kind: 'rate' },
  ];
  return <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-4">
    {rows.map(row => <article key={row.key} className="min-w-0 rounded-2xl border border-outline-variant bg-surface-card p-4">
      <h4 className="font-label text-label-md text-on-surface-variant">{row.title}</h4>
      <p className="mt-3 text-body-sm text-on-surface-variant">Current period</p>
      <p className="font-headline text-title-lg text-on-surface">{row.kind === 'rate'
        ? row.current === null ? 'N/A' : `${row.current}%` : <MoneyAmount paise={row.current} />}</p>
      <p className="mt-2 text-body-sm text-on-surface-variant">Comparison period</p>
      <p className="font-label text-label-lg text-on-surface">{row.kind === 'rate'
        ? row.previous === null ? 'N/A' : `${row.previous}%` : <MoneyAmount paise={row.previous} />}</p>
      <div className="mt-3 border-t border-outline-variant pt-3 text-body-sm">
        <span className="text-on-surface-variant">Change: </span>{row.kind === 'rate'
          ? row.change.differencePercentagePoints === null ? 'N/A · income missing in a period' : `${signed(row.change.differencePercentagePoints)} percentage points`
          : <><MoneyDelta value={row.change.differencePaise} />{row.key !== 'moneyLeft' && <span className="ml-1 text-on-surface-variant">({formatPercent(row.change.percentChange) ?? (row.current > 0 ? 'new activity' : 'no previous activity')})</span>}</>}
      </div>
    </article>)}
  </div>;
}

function PairedBarChart({ data }) {
  const groups = [
    { label: 'Income', current: data.current.incomePaise, previous: data.comparison.incomePaise },
    { label: 'Expenses', current: data.current.expensesPaise, previous: data.comparison.expensesPaise },
  ];
  const max = Math.max(1, ...groups.flatMap(row => [row.current, row.previous]));
  return <section className={panelClass} aria-labelledby="compare-totals-heading">
    <h3 id="compare-totals-heading" className="font-headline text-title-lg">Income and expense comparison</h3>
    <div aria-hidden="true" className="mt-4 space-y-4">
      {groups.map(row => <div key={row.label}>
        <p className="mb-1 font-label text-label-md">{row.label}</p>
        <div className="space-y-1.5">
          <div className="h-3 rounded-full bg-surface-subtle"><div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(0, row.current / max * 100)}%` }} /></div>
          <div className="h-3 rounded-full bg-surface-subtle"><div className="h-full rounded-full bg-primary-container" style={{ width: `${Math.max(0, row.previous / max * 100)}%` }} /></div>
        </div>
      </div>)}
    </div>
    <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-body-sm"><span><span aria-hidden="true" className="mr-1 text-primary">■</span>Current period</span><span><span aria-hidden="true" className="mr-1 text-primary-container">■</span>Comparison period</span></div>
    <div className="mt-4 min-w-0"><table className="w-full table-fixed text-left text-xs sm:text-body-sm">
      <caption className="sr-only">Income and expense values for each comparison period</caption>
      <thead><tr className="border-b border-outline-variant"><th scope="col" className="w-1/4 break-words px-1 py-2">Type</th><th scope="col" className="w-[35%] break-words px-1 py-2">Current</th><th scope="col" className="w-[40%] break-words px-1 py-2">Compared with</th></tr></thead>
      <tbody>{groups.map(row => <tr key={row.label} className="border-b border-outline-variant"><th scope="row" className="break-words px-1 py-2 font-label">{row.label}</th><td className="break-words px-1"><MoneyAmount paise={row.current} /></td><td className="break-words px-1"><MoneyAmount paise={row.previous} /></td></tr>)}</tbody>
    </table></div>
  </section>;
}

function CategoryComparison({ categories }) {
  if (!categories.length) return <Card className={panelClass}><h3 className="font-headline text-title-lg">Category spending changes</h3><p className="mt-3 text-body-md text-on-surface-variant">No expense categories were recorded in either period.</p></Card>;
  const max = Math.max(1, ...categories.map(item => Math.abs(item.differencePaise)));
  return <section className={panelClass} aria-labelledby="compare-category-heading">
    <h3 id="compare-category-heading" className="font-headline text-title-lg">Category spending changes</h3>
    <p className="mt-1 text-body-sm text-on-surface-variant">Bars show the signed change in recorded expenses.</p>
    <ul aria-hidden="true" className="mt-4 space-y-3">{categories.map(item => <li key={item.categoryId || 'unknown'}>
      <div className="mb-1 flex items-center justify-between gap-3 text-body-sm"><span className="truncate font-label">{item.name}</span><span className={item.differencePaise > 0 ? 'text-expense' : item.differencePaise < 0 ? 'text-income' : 'text-on-surface-variant'}>{item.differencePaise > 0 ? 'Increase' : item.differencePaise < 0 ? 'Decrease' : 'No change'}</span></div>
      <div className="h-3 overflow-hidden rounded-full bg-surface-subtle"><div className={`h-full rounded-full ${item.differencePaise > 0 ? 'bg-expense' : 'bg-income'}`} style={{ width: `${Math.abs(item.differencePaise) / max * 100}%` }} /></div>
    </li>)}</ul>
    <div className="mt-4 min-w-0"><table className="w-full table-fixed text-left text-xs sm:text-body-sm">
      <caption className="sr-only">Current and comparison expense totals and change by category</caption>
      <thead><tr className="border-b border-outline-variant"><th scope="col" className="w-[34%] break-words px-1 py-2">Category</th><th scope="col" className="w-[66%] break-words px-1 py-2">Recorded comparison</th></tr></thead>
      <tbody>{categories.map(item => <tr key={item.categoryId || 'unknown'} className="border-b border-outline-variant"><th scope="row" className="break-words px-1 py-2 font-label">{item.name}</th><td className="px-1 py-2"><div>Current: <span className="whitespace-nowrap"><MoneyAmount paise={item.currentExpensesPaise} /></span></div><div>Compared: <span className="whitespace-nowrap"><MoneyAmount paise={item.comparisonExpensesPaise} /></span></div><div className="mt-1"><MoneyDelta value={item.differencePaise} /> <span className="text-on-surface-variant">{formatPercent(item.percentChange) ?? (item.currentExpensesPaise > 0 ? 'new spending' : 'no comparison spending')}</span></div></td></tr>)}</tbody>
    </table></div>
  </section>;
}

function insightText(item) {
  const amount = item.differencePaise === undefined ? '' : ` by ${formatInrFromPaise(Math.abs(item.differencePaise))}`;
  switch (item.code) {
    case 'EXPENSES_INCREASED': return `Recorded expenses increased${amount} compared with the selected comparison period.`;
    case 'EXPENSES_DECREASED': return `Recorded expenses decreased${amount} compared with the selected comparison period.`;
    case 'CATEGORY_SPENDING_INCREASED': return `${item.categoryName} expenses increased${amount}.`;
    case 'CATEGORY_SPENDING_DECREASED': return `${item.categoryName} expenses decreased${amount}.`;
    case 'SAVINGS_RATE_INCREASED': return `Savings rate increased by ${item.differencePercentagePoints} percentage points.`;
    case 'SAVINGS_RATE_DECREASED': return `Savings rate decreased by ${Math.abs(item.differencePercentagePoints)} percentage points.`;
    case 'INCOME_INCREASED': return `Recorded income increased${amount}.`;
    case 'INCOME_DECREASED': return `Recorded income decreased${amount}.`;
    case 'NO_ACTIVITY': return 'No transactions were recorded in either period.';
    default: return 'No material change was recorded between these periods.';
  }
}

function ComparisonResults({ data, visible }) {
  const currentPeriod = periodText(data.periods.current);
  const comparisonPeriod = periodText(data.periods.comparison);
  const today = utcDate(new Date()).getTime();
  const currentInProgress = data.periods.current.incomplete && new Date(data.periods.current.effectiveCutoffUtc).getTime() > today;
  const comparisonInProgress = data.periods.comparison.incomplete && new Date(data.periods.comparison.effectiveCutoffUtc).getTime() > today;
  const hidden = !visible;
  return <div className="flex min-w-0 flex-col gap-4" aria-live="polite">
    <div className="flex flex-col gap-1 rounded-xl bg-surface-subtle p-3 text-body-sm text-on-surface-variant sm:flex-row sm:justify-between">
      <p><span className="font-label text-on-surface">Current period:</span> {currentPeriod}{currentInProgress && <span className="ml-2 rounded-full bg-primary-container px-2 py-0.5 font-label text-label-sm text-on-primary-container">In progress</span>}</p>
      <p><span className="font-label text-on-surface">Compared with:</span> {comparisonPeriod}{comparisonInProgress && <span className="ml-2 rounded-full bg-primary-container px-2 py-0.5 font-label text-label-sm text-on-primary-container">In progress</span>}</p>
    </div>
    {hidden ? <HiddenChart /> : data.current.count === 0 && data.comparison.count === 0
      ? <StatusBanner message="No transactions were recorded in either period. Add records to compare your financial activity." />
      : <>
        <SummaryCards data={data} />
        <PairedBarChart data={data} />
        <CategoryComparison categories={data.categories} />
        <section className={panelClass} aria-labelledby="comparison-insights-heading">
          <h3 id="comparison-insights-heading" className="font-headline text-title-lg">Spending insights</h3>
          <p className="mt-1 text-body-sm text-on-surface-variant">Factual observations from these recorded periods.</p>
          {data.insights.length ? <ul className="mt-3 list-disc space-y-2 pl-5 text-body-md">{data.insights.slice(0, 3).map((item, index) => <li key={`${item.code}-${item.categoryId || index}`}>{insightText(item)}</li>)}</ul>
            : <p className="mt-3 text-body-md text-on-surface-variant">There is not enough activity to identify a spending change.</p>}
        </section>
      </>}
  </div>;
}

export function AdvancedComparisonPanel({ activePro, expiredPro, visible, onSelectionChange }) {
  const [query, setQuery] = useState(() => {
    const today = new Date();
    return { period: 'month', year: today.getUTCFullYear(), month: today.getUTCMonth() + 1 };
  });
  const [retry, setRetry] = useState(0);
  const [state, setState] = useState({ loading: false, data: null, error: '' });
  const now = new Date();
  const queryKey = JSON.stringify(query);
  const stableQuery = useMemo(() => JSON.parse(queryKey), [queryKey]);
  const validationError = stableQuery.period === 'custom' ? customError(stableQuery, now) : '';

  useEffect(() => { onSelectionChange?.(stableQuery); }, [onSelectionChange, stableQuery]);

  useEffect(() => {
    let active = true;
    if (!activePro) { setState({ loading: false, data: null, error: '' }); return () => { active = false; }; }
    if (validationError) { setState({ loading: false, data: null, error: '' }); return () => { active = false; }; }
    setState({ loading: true, data: null, error: '' });
    fetchSpendingComparison(stableQuery).then(data => { if (active) setState({ loading: false, data, error: '' }); })
      .catch(error => { if (active) setState({ loading: false, data: null, error: error.message || 'Could not load the comparison. Please try again.' }); });
    return () => { active = false; };
  }, [activePro, stableQuery, retry, validationError]);

  if (!activePro) return <section className={panelClass} aria-labelledby="advanced-comparison-heading">
    <p className="font-label text-label-md text-primary">Pro feature</p>
    <h3 id="advanced-comparison-heading" className="mt-1 font-headline text-title-lg">Advanced spending comparisons</h3>
    <p className="mt-2 text-body-md text-on-surface-variant">Compare income, expenses, Money Left, savings rate and category changes across selected periods.</p>
    {expiredPro && <p className="mt-2 text-body-sm text-on-surface">Your Pro membership has expired. Renew to access advanced comparisons.</p>}
    <Link to="/upgrade" className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-primary px-4 font-label text-label-lg text-on-primary hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">{expiredPro ? 'Renew Pro membership' : 'See Pro membership'}</Link>
  </section>;

  const customInvalid = stableQuery.period === 'custom' && Boolean(validationError);
  const showResults = state.data || state.loading || state.error || customInvalid;
  return <section className="flex min-w-0 flex-col gap-4" aria-labelledby="advanced-comparison-heading">
    <div className={panelClass}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div><p className="font-label text-label-md text-primary">Pro feature</p><h3 id="advanced-comparison-heading" className="mt-1 font-headline text-title-lg">Advanced spending comparisons</h3>
          <p className="mt-1 text-body-sm text-on-surface-variant">Compare recorded financial activity across two UTC periods. Insights describe the data and do not predict future spending.</p></div>
        <span className="rounded-full bg-primary-container px-3 py-1 font-label text-label-sm text-on-primary-container">Pro</span>
      </div>
      <PeriodControls query={stableQuery} setQuery={setQuery} now={now} />
    </div>
    {state.loading && <p role="status" className={panelClass}>Loading advanced comparison…</p>}
    {state.error && <div className="flex flex-col items-start gap-2"><StatusBanner variant="error" message={state.error} /><Button variant="secondary" onClick={() => setRetry(value => value + 1)}>Retry comparison</Button></div>}
    {customInvalid && <StatusBanner variant="info" message={validationError} />}
    {state.data && !state.loading && !state.error && <ComparisonResults data={state.data} visible={visible} />}
    {!showResults && <p className="sr-only" role="status">Choose two periods to compare.</p>}
  </section>;
}
