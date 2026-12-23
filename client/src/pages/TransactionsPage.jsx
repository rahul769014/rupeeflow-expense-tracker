import { useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Button } from '../components/common/Button.jsx';
import { EmptyState } from '../components/common/EmptyState.jsx';
import { Modal } from '../components/common/Modal.jsx';
import { Skeleton } from '../components/common/Skeleton.jsx';
import { StatusBanner } from '../components/common/StatusBanner.jsx';
import { EyeIcon } from '../components/dashboard/EyeIcon.jsx';
import { MoneyAmount } from '../components/dashboard/MoneyAmount.jsx';
import { RecentlyDeleted } from '../components/transactions/RecentlyDeleted.jsx';
import { fetchCategories } from '../store/slices/categorySlice.js';
import { DEFAULT_TRANSACTION_FILTERS, fetchTransactions, resetTransactionFilters, setTransactionFilters } from '../store/slices/transactionSlice.js';
import { openCreateTransactionModal, openDeleteConfirm, openDetailModal, openEditTransactionModal, setAmountsVisible } from '../store/slices/uiSlice.js';
import { getCategoryStyle } from '../utils/categoryStyles.js';
import { formatDisplayDate } from '../utils/formatDate.js';

const fieldClass = 'min-h-11 w-full rounded-xl border border-outline-variant bg-surface-card px-3 font-body text-body-md text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary';
const sortOptions = [
  ['date:desc', 'Date: newest first'], ['date:asc', 'Date: oldest first'],
  ['amountPaise:desc', 'Amount: highest first'], ['amountPaise:asc', 'Amount: lowest first'],
  ['createdAt:desc', 'Added: newest first'], ['createdAt:asc', 'Added: oldest first'],
];
const actions = [
  { label: 'View', icon: 'visibility', action: openDetailModal },
  { label: 'Correct transaction', icon: 'edit', action: openEditTransactionModal },
  { label: 'Delete', icon: 'delete', action: openDeleteConfirm },
];

function validDateText(value) {
  if (!value) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00.000Z');
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function TransactionRow({ tx, visible, onAction }) {
  const title = tx.title?.trim() || tx.category?.name || 'Transaction';
  const style = getCategoryStyle(tx.category || { type: tx.type });
  const income = tx.type === 'income';
  return <li className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-2 border-t border-outline-variant px-4 py-4 sm:flex sm:px-6">
    <span aria-hidden="true" className={'grid h-11 w-11 shrink-0 place-items-center rounded-xl ' + (visible ? style.badgeClass : 'bg-surface-subtle text-on-surface-variant')}>
      <span className="material-symbols-outlined text-title-lg">{visible ? style.icon : 'receipt_long'}</span>
    </span>
    <div className="min-w-0 flex-1">
      <p className="break-words font-label text-label-lg text-on-surface">{visible ? title : 'Transaction'}</p>
      <p className="mt-0.5 font-body text-body-sm text-on-surface-variant">
        {visible ? (tx.category?.name || 'Category') + ' · ' : ''}{formatDisplayDate(tx.date)} · {income ? 'Income' : 'Expense'}
        {visible && tx.paymentMethod ? ' · ' + tx.paymentMethod : ''}
      </p>
    </div>
    <div className={'col-start-2 font-label text-label-lg ' + (income ? 'text-on-income-container' : 'text-on-expense-container')}>
      <MoneyAmount paise={tx.amountPaise} type={tx.type} visible={visible} />
    </div>
    <div className="col-span-2 flex flex-wrap justify-end gap-1 sm:w-auto">
      {actions.map(({ label, icon, action }) => <button key={label} type="button"
        aria-label={label + ' ' + (visible ? title : 'transaction on ' + formatDisplayDate(tx.date))}
        onClick={() => onAction(action, tx)}
        className={'inline-flex min-h-11 items-center gap-1 rounded-xl px-2 font-label text-label-md text-on-surface-variant focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ' + (label === 'Delete' ? 'hover:bg-expense-container hover:text-on-expense-container' : 'hover:bg-surface-subtle hover:text-primary')}>
        <span className="material-symbols-outlined text-title-lg" aria-hidden="true">{icon}</span>
        {label}
      </button>)}
    </div>
  </li>;
}

export function TransactionsPage() {
  const dispatch = useDispatch();
  const { items: categories, loaded: categoriesLoaded } = useSelector(state => state.categories);
  const { items, pagination, summary, filters, loading, error } = useSelector(state => state.transactions);
  const visible = useSelector(state => state.ui.amountsVisible !== false);
  const [search, setSearch] = useState(filters.search);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [pending, setPending] = useState(null);
  const [showDeleted, setShowDeleted] = useState(false);
  const [dateText, setDateText] = useState({ startDate: filters.startDate, endDate: filters.endDate });
  const [dateTextError, setDateTextError] = useState('');
  const invalidDates = Boolean(filters.startDate && filters.endDate && filters.startDate > filters.endDate);
  const categoriesForType = useMemo(() => categories.filter(cat => !filters.type || cat.type === filters.type), [categories, filters.type]);

  useEffect(() => { if (!categoriesLoaded) dispatch(fetchCategories()); }, [categoriesLoaded, dispatch]);
  useEffect(() => { setSearch(filters.search); }, [filters.search]);
  useEffect(() => {
    setDateText({ startDate: filters.startDate, endDate: filters.endDate });
    setDateTextError('');
  }, [filters.startDate, filters.endDate]);
  useEffect(() => { if (!visible) setSearch(''); }, [visible]);
  useEffect(() => {
    if (!visible || search.trim() === filters.search) return undefined;
    const timer = window.setTimeout(() => dispatch(setTransactionFilters({ search: search.trim() })), 300);
    return () => window.clearTimeout(timer);
  }, [search, filters.search, visible, dispatch]);
  useEffect(() => {
    if (!visible && (filters.search || filters.categoryId || filters.paymentMethod || filters.sortBy === 'amountPaise')) {
      dispatch(setTransactionFilters({ search: '', categoryId: '', paymentMethod: '',
        ...(filters.sortBy === 'amountPaise' ? { sortBy: 'date', sortOrder: 'desc' } : {}) }));
      setSearch('');
    }
  }, [visible, filters, dispatch]);
  useEffect(() => {
    if (!invalidDates && (visible || (!filters.search && !filters.categoryId && !filters.paymentMethod && filters.sortBy !== 'amountPaise'))) {
      const request = dispatch(fetchTransactions(filters));
      return () => request.abort();
    }
    return undefined;
  }, [filters, invalidDates, visible, dispatch]);

  const change = patch => dispatch(setTransactionFilters(patch));
  function reset() { setSearch(''); dispatch(resetTransactionFilters()); }
  function changeType(type) {
    const selected = categories.find(cat => cat.id === filters.categoryId);
    change({ type, ...(selected && type && selected.type !== type ? { categoryId: '' } : {}) });
  }
  function act(action, tx) {
    if (!visible) { setPending({ action, tx }); return; }
    dispatch(action(tx));
  }
  function reveal() {
    if (!pending) return;
    dispatch(setAmountsVisible(true));
    dispatch(pending.action(pending.tx));
    setPending(null);
  }
  const advancedCount = [filters.categoryId, filters.paymentMethod, filters.startDate, filters.endDate].filter(Boolean).length;
  const active = Boolean(filters.search || filters.type || advancedCount || filters.sortBy !== DEFAULT_TRANSACTION_FILTERS.sortBy || filters.sortOrder !== DEFAULT_TRANSACTION_FILTERS.sortOrder);
  const first = pagination.totalItems ? (pagination.page - 1) * pagination.limit + 1 : 0;
  const last = Math.min(pagination.totalItems, pagination.page * pagination.limit);
  const sortValue = filters.sortBy + ':' + filters.sortOrder;
  return <div className="flex min-w-0 flex-col gap-5 sm:gap-6">
    <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end" aria-label="Transaction tools">
      <div>
        <h2 className="font-headline text-headline-lg text-on-surface">Your transaction history</h2>
        <p className="mt-1 font-body text-body-md text-on-surface-variant">Find and manage your income and expenses.</p>
      </div>
      <div className="flex flex-wrap gap-2">
      <Button variant="secondary" onClick={() => setShowDeleted(!showDeleted)} aria-pressed={showDeleted}>
        {showDeleted ? 'Active transactions' : 'Recently Deleted'}
      </Button>
      <Button variant="secondary" className="sm:hidden" onClick={() => dispatch(openCreateTransactionModal('income'))}>
        <span className="material-symbols-outlined" aria-hidden="true">add</span> Add income
      </Button>
      <button type="button" aria-label={visible ? 'Hide amounts' : 'Show amounts'} aria-pressed={!visible}
        onClick={() => dispatch(setAmountsVisible(!visible))}
        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-outline-variant bg-surface-card px-3 font-label text-label-lg text-on-surface hover:bg-surface-subtle">
        <EyeIcon hidden={!visible} /> {visible ? 'Hide amounts' : 'Show amounts'}
      </button>
      </div>
    </section>
    {showDeleted ? <RecentlyDeleted visible={visible} /> : <>
    <section aria-label="Filtered transaction summary" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      <div className="rounded-2xl border border-outline-variant bg-surface-card p-4 shadow-card">
        <p className="font-body text-body-sm text-on-surface-variant">Matching transactions</p>
        <p className="mt-1 font-headline text-headline-md text-on-surface">{loading || error || invalidDates ? '—' : summary.filteredCount}</p>
      </div>
      {[['Money received', 'income', summary.totalInflowPaise], ['Money spent', 'expense', summary.totalOutflowPaise]].map(([label, type, amount]) =>
        <div key={type} className="rounded-2xl border border-outline-variant bg-surface-card p-4 shadow-card">
          <p className="font-body text-body-sm text-on-surface-variant">{label} · current results</p>
          <p className={'mt-1 font-headline text-headline-md ' + (type === 'income' ? 'text-on-income-container' : 'text-on-expense-container')}>
            {loading || error || invalidDates ? '—' : <MoneyAmount paise={amount} type={type} visible={visible} />}
          </p>
        </div>)}
    </section>
    <section aria-label="Transaction history" aria-busy={loading} className="overflow-hidden rounded-2xl border border-outline-variant bg-surface-card shadow-card">
      <div className="flex flex-col gap-4 p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-headline text-title-lg text-on-surface">All transactions</h3>
          {active && <Button variant="secondary" onClick={reset}>Clear filters</Button>}
        </div>
        <div className="flex flex-wrap gap-2" aria-label="Transaction type">
          {[['', 'All types'], ['income', 'Income'], ['expense', 'Expense']].map(([value, label]) =>
            <button key={label} type="button" aria-pressed={filters.type === value} onClick={() => changeType(value)}
              className={'min-h-11 rounded-xl border px-4 font-label text-label-lg focus-visible:ring-2 focus-visible:ring-primary ' +
                (filters.type === value ? 'border-primary bg-primary-container text-on-primary-container' : 'border-outline-variant text-on-surface-variant hover:bg-surface-subtle')}>
              {label}
            </button>)}
        </div>
        <div className="grid gap-3 sm:grid-cols-[1fr_auto_auto]">
          {visible ? <label className="flex min-w-0 flex-col gap-1 font-label text-label-md text-on-surface-variant">
            Search
            <input type="search" aria-label="Search transactions" maxLength={100} placeholder="Title or note" value={search} onChange={e => setSearch(e.target.value)} className={fieldClass} />
          </label> : <p className="self-end font-body text-body-sm text-on-surface-variant">Show amounts to search transaction details.</p>}
          <label className="flex flex-col gap-1 font-label text-label-md text-on-surface-variant">Sort by
            <select aria-label="Sort transactions" className={fieldClass} value={sortValue} onChange={e => {
              const [sortBy, sortOrder] = e.target.value.split(':'); change({ sortBy, sortOrder });
            }}>
              {sortOptions.filter(([value]) => visible || !value.startsWith('amountPaise')).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <button type="button" aria-expanded={filtersOpen} aria-controls="transaction-filters" onClick={() => setFiltersOpen(!filtersOpen)}
            className="inline-flex min-h-11 items-center justify-center gap-2 self-end rounded-xl border border-outline-variant px-4 font-label text-label-lg text-on-surface hover:bg-surface-subtle">
            <span className="material-symbols-outlined" aria-hidden="true">tune</span> Filters{advancedCount ? ' (' + advancedCount + ')' : ''}
          </button>
        </div>
        {filtersOpen && <div id="transaction-filters" className="grid gap-3 rounded-xl bg-surface-subtle p-4 sm:grid-cols-2 xl:grid-cols-4">
          {visible && <>
            <label className="flex flex-col gap-1 font-label text-label-md text-on-surface-variant">Category
              <select className={fieldClass} aria-label="Filter by category" value={filters.categoryId} onChange={e => change({ categoryId: e.target.value })}>
                <option value="">All categories</option>
                {categoriesForType.map(cat => <option key={cat.id} value={cat.id}>{cat.name}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1 font-label text-label-md text-on-surface-variant">Payment method
              <select className={fieldClass} aria-label="Filter by payment method" value={filters.paymentMethod} onChange={e => change({ paymentMethod: e.target.value })}>
                <option value="">All methods</option><option>Digital / UPI</option><option>Cash</option>
              </select>
            </label>
          </>}
          {[['startDate', 'Start date'], ['endDate', 'End date']].map(([key, label]) =>
            <label key={key} className="flex flex-col gap-1 font-label text-label-md text-on-surface-variant">{label}
              <input type="date" className={fieldClass} aria-label={label} value={filters[key]} onChange={e => change({ [key]: e.target.value })} />
            </label>)}
        </div>}
        {filtersOpen && <details className="text-body-sm text-on-surface-variant">
          <summary className="cursor-pointer text-primary">Enter dates as text</summary>
          <form className="mt-3 flex flex-wrap items-end gap-3" onSubmit={e => {
            e.preventDefault();
            if (!validDateText(dateText.startDate) || !validDateText(dateText.endDate) ||
                (dateText.startDate && dateText.endDate && dateText.startDate > dateText.endDate)) {
              setDateTextError('Use valid YYYY-MM-DD dates in chronological order.');
              return;
            }
            setDateTextError('');
            change(dateText);
          }}>
            {[['startDate', 'Start date text'], ['endDate', 'End date text']].map(([key, label]) =>
              <label key={key} className="flex flex-col gap-1">{label}
                <input className={fieldClass} type="text" placeholder="YYYY-MM-DD" value={dateText[key]}
                  onChange={e => setDateText({ ...dateText, [key]: e.target.value })} />
              </label>)}
            <Button type="submit" variant="secondary">Apply dates</Button>
            {dateTextError && <p role="alert">{dateTextError}</p>}
          </form>
        </details>}
        {invalidDates && <StatusBanner variant="error" message="Start date must be on or before end date." />}
        {error && !invalidDates && <div className="flex flex-wrap items-center gap-3">
          <StatusBanner variant="error" message={error} /><Button variant="secondary" onClick={() => dispatch(fetchTransactions(filters))}>Retry</Button>
        </div>}
      </div>
      {loading ? <div role="status" className="space-y-3 px-4 pb-6 sm:px-6"><span className="sr-only">Loading transactions</span>
        {[0, 1, 2].map(i => <Skeleton key={i} className="h-16 w-full" />)}</div>
      : error || invalidDates ? null
      : !items.length ? <EmptyState icon={active ? 'search_off' : 'receipt_long'}
          title={active ? 'No matching transactions' : 'No transactions yet'}
          description={active ? 'Try a different search or clear your filters.' : 'Add income or an expense to start your history.'}
          actionLabel={active ? 'Clear filters' : 'Add expense'}
          onAction={active ? reset : () => dispatch(openCreateTransactionModal('expense'))} />
      : <ul>{items.map(tx => <TransactionRow key={tx.id} tx={tx} visible={visible} onAction={act} />)}</ul>}
      {!loading && !error && !invalidDates && pagination.totalItems > 0 && <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-outline-variant bg-surface px-4 py-4 sm:px-6">
        <p className="font-body text-body-sm text-on-surface-variant" aria-live="polite">Showing {first}–{last} of {pagination.totalItems}</p>
        <div className="flex items-center gap-2">
          <Button variant="secondary" disabled={!pagination.hasPrevPage} onClick={() => change({ page: pagination.page - 1 })}>Previous</Button>
          <span className="font-label text-label-md text-on-surface-variant">{pagination.page} / {Math.max(1, pagination.totalPages)}</span>
          <Button variant="secondary" disabled={!pagination.hasNextPage} onClick={() => change({ page: pagination.page + 1 })}>Next</Button>
        </div>
      </footer>}
    </section>
    </>}
    <Modal isOpen={Boolean(pending)} onClose={() => setPending(null)} title="Show transaction details?" maxWidthClass="max-w-md"
      footer={<><Button variant="secondary" onClick={() => setPending(null)}>Cancel</Button><Button onClick={reveal}>Show amounts and continue</Button></>}>
      <p className="p-6 font-body text-body-md text-on-surface-variant">Viewing or changing this transaction will show financial details across the app.</p>
    </Modal>
  </div>;
}

