import { useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Button } from '../components/common/Button.jsx';
import { EmptyState } from '../components/common/EmptyState.jsx';
import { Skeleton } from '../components/common/Skeleton.jsx';
import { StatusBanner } from '../components/common/StatusBanner.jsx';
import { CategoryBadge } from '../components/transactions/CategoryBadge.jsx';
import { fetchCategories } from '../store/slices/categorySlice.js';
import {
  DEFAULT_TRANSACTION_FILTERS,
  fetchTransactions,
  resetTransactionFilters,
  setTransactionFilters,
} from '../store/slices/transactionSlice.js';
import {
  openCreateTransactionModal,
  openDeleteConfirm,
  openDetailModal,
  openEditTransactionModal,
} from '../store/slices/uiSlice.js';
import { formatInrFromPaise } from '../utils/formatCurrency.js';
import { formatDisplayDate } from '../utils/formatDate.js';

export function TransactionsPage() {
  const dispatch = useDispatch();
  const categories = useSelector((state) => state.categories.items);
  const categoriesLoaded = useSelector((state) => state.categories.loaded);
  const { items, pagination, summary, filters, loading, error } = useSelector(
    (state) => state.transactions
  );

  const [searchInput, setSearchInput] = useState(filters.search);

  useEffect(() => {
    if (!categoriesLoaded) {
      dispatch(fetchCategories());
    }
  }, [categoriesLoaded, dispatch]);

  // Keep local search input aligned when filters are reset externally
  useEffect(() => {
    setSearchInput(filters.search);
  }, [filters.search]);

  // Debounce search query changes before querying backend
  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === filters.search) return undefined;

    const timer = window.setTimeout(() => {
      dispatch(setTransactionFilters({ search: trimmed }));
    }, 300);

    return () => window.clearTimeout(timer);
  }, [searchInput, filters.search, dispatch]);

  const dateRangeInvalid =
    Boolean(filters.startDate) &&
    Boolean(filters.endDate) &&
    filters.startDate > filters.endDate;

  useEffect(() => {
    if (dateRangeInvalid) return;
    dispatch(fetchTransactions(filters));
  }, [filters, dateRangeInvalid, dispatch]);

  const visibleCategories = useMemo(() => {
    if (!filters.type) return categories;
    return categories.filter((cat) => cat.type === filters.type);
  }, [categories, filters.type]);

  const hasActiveFilters =
    Boolean(filters.search) ||
    Boolean(filters.type) ||
    Boolean(filters.categoryId) ||
    Boolean(filters.paymentMethod) ||
    Boolean(filters.startDate) ||
    Boolean(filters.endDate) ||
    filters.sortBy !== DEFAULT_TRANSACTION_FILTERS.sortBy ||
    filters.sortOrder !== DEFAULT_TRANSACTION_FILTERS.sortOrder;

  const handleTypeFilterChange = (nextType) => {
    const selectedCategory = categories.find((cat) => cat.id === filters.categoryId);
    const shouldClearCategory =
      selectedCategory && nextType && selectedCategory.type !== nextType;

    dispatch(
      setTransactionFilters({
        type: nextType,
        ...(shouldClearCategory ? { categoryId: '' } : {}),
      })
    );
  };

  const handleSortHeaderClick = (field) => {
    if (filters.sortBy === field) {
      dispatch(
        setTransactionFilters({
          sortOrder: filters.sortOrder === 'desc' ? 'asc' : 'desc',
        })
      );
    } else {
      dispatch(setTransactionFilters({ sortBy: field, sortOrder: 'desc' }));
    }
  };

  const handleReset = () => {
    setSearchInput('');
    dispatch(resetTransactionFilters());
  };

  const startEntry =
    pagination.totalItems === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1;
  const endEntry = Math.min(pagination.totalItems, pagination.page * pagination.limit);

  return (
    <div className="flex flex-col gap-4">
      {/* Ledger Summary Strip (3 KPI cards) */}
      <section aria-label="Ledger summary" className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-stretch">
        <article className="bg-surface-card rounded-md border border-outline-variant p-4 shadow-sm flex items-center justify-between gap-3 h-full">
          <div>
            <p className="font-body text-body-sm text-on-surface-variant">Filtered Entries</p>
            <p className="font-headline text-headline-md text-on-surface tabular-nums mt-0.5">
              {summary.filteredCount}{' '}
              {summary.filteredCount === 1 ? 'transaction' : 'transactions'}
            </p>
          </div>
          <span className="w-9 h-9 rounded-full bg-surface-subtle text-on-surface-variant flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              receipt_long
            </span>
          </span>
        </article>

        <article className="bg-surface-card rounded-md border border-outline-variant p-4 shadow-sm flex items-center justify-between gap-3 h-full">
          <div>
            <p className="font-body text-body-sm text-on-surface-variant">Total Inflow</p>
            <p className="font-headline text-headline-md text-on-income-container tabular-nums mt-0.5">
              {formatInrFromPaise(summary.totalInflowPaise, { type: 'income' })}
            </p>
          </div>
          <span className="w-9 h-9 rounded-full bg-income-container text-on-income-container flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              south_west
            </span>
          </span>
        </article>

        <article className="bg-surface-card rounded-md border border-outline-variant p-4 shadow-sm flex items-center justify-between gap-3 h-full">
          <div>
            <p className="font-body text-body-sm text-on-surface-variant">Total Outflow</p>
            <p className="font-headline text-headline-md text-on-expense-container tabular-nums mt-0.5">
              {formatInrFromPaise(summary.totalOutflowPaise, { type: 'expense' })}
            </p>
          </div>
          <span className="w-9 h-9 rounded-full bg-expense-container text-on-expense-container flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              north_east
            </span>
          </span>
        </article>
      </section>

      {/* Full Transactions Ledger Card */}
      <section
        aria-label="All transactions"
        className="bg-surface-card rounded-md border border-outline-variant shadow-sm overflow-hidden flex flex-col"
      >
        {/* Filter Toolbar */}
        <div className="p-4 sm:p-5 border-b border-outline-variant flex flex-col gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-headline text-title-lg text-on-surface">Transaction History</h2>
              <p className="font-body text-body-sm text-on-surface-variant">
                Search and filter entries by type, category, payment method, or date range.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                className="sm:hidden"
                onClick={() => dispatch(openCreateTransactionModal('income'))}
              >
                + Add Income
              </Button>
              {hasActiveFilters && (
                <Button variant="secondary" size="sm" onClick={handleReset}>
                  Reset Filters
                </Button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {/* Search */}
            <div className="relative flex items-center">
              <span
                className="absolute left-3 text-on-surface-variant pointer-events-none flex items-center"
                aria-hidden="true"
              >
                <span className="material-symbols-outlined text-title-md">search</span>
              </span>
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search title or note..."
                aria-label="Search transactions"
                className="w-full rounded border border-outline-variant bg-surface-card pl-9 pr-3 py-2 font-body text-body-md text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>

            {/* Type Filter */}
            <select
              aria-label="Filter by transaction type"
              value={filters.type}
              onChange={(e) => handleTypeFilterChange(e.target.value)}
              className="w-full rounded border border-outline-variant bg-surface-card px-3 py-2 font-body text-body-md text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            >
              <option value="">All Types</option>
              <option value="income">Income</option>
              <option value="expense">Expense</option>
            </select>

            {/* Category Filter */}
            <select
              aria-label="Filter by category"
              value={filters.categoryId}
              onChange={(e) => dispatch(setTransactionFilters({ categoryId: e.target.value }))}
              className="w-full rounded border border-outline-variant bg-surface-card px-3 py-2 font-body text-body-md text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            >
              <option value="">All Categories</option>
              {visibleCategories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>

            {/* Payment Method Filter */}
            <select
              aria-label="Filter by payment method"
              value={filters.paymentMethod}
              onChange={(e) => dispatch(setTransactionFilters({ paymentMethod: e.target.value }))}
              className="w-full rounded border border-outline-variant bg-surface-card px-3 py-2 font-body text-body-md text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            >
              <option value="">All Methods</option>
              <option value="Digital / UPI">Digital / UPI</option>
              <option value="Cash">Cash</option>
            </select>
          </div>

          {/* Date Range & Sort Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-md text-on-surface-variant">From Date</span>
              <input
                type="date"
                aria-label="Start date"
                value={filters.startDate}
                onChange={(e) => dispatch(setTransactionFilters({ startDate: e.target.value }))}
                className="w-full rounded border border-outline-variant bg-surface-card px-3 py-2 font-body text-body-sm text-on-surface tabular-nums focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-md text-on-surface-variant">To Date</span>
              <input
                type="date"
                aria-label="End date"
                value={filters.endDate}
                onChange={(e) => dispatch(setTransactionFilters({ endDate: e.target.value }))}
                className="w-full rounded border border-outline-variant bg-surface-card px-3 py-2 font-body text-body-sm text-on-surface tabular-nums focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-md text-on-surface-variant">Sort By</span>
              <select
                aria-label="Sort transactions by"
                value={filters.sortBy}
                onChange={(e) => dispatch(setTransactionFilters({ sortBy: e.target.value }))}
                className="w-full rounded border border-outline-variant bg-surface-card px-3 py-2 font-body text-body-sm text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                <option value="date">Transaction Date</option>
                <option value="amountPaise">Amount</option>
                <option value="createdAt">Created Time</option>
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-md text-on-surface-variant">Order</span>
              <select
                aria-label="Sort order"
                value={filters.sortOrder}
                onChange={(e) => dispatch(setTransactionFilters({ sortOrder: e.target.value }))}
                className="w-full rounded border border-outline-variant bg-surface-card px-3 py-2 font-body text-body-sm text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                <option value="desc">Newest / Highest First</option>
                <option value="asc">Oldest / Lowest First</option>
              </select>
            </label>
          </div>

          {dateRangeInvalid && (
            <StatusBanner
              variant="error"
              message="From Date must be earlier than or equal to To Date."
            />
          )}

          {error && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex-1">
                <StatusBanner variant="error" message={error} />
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => dispatch(fetchTransactions(filters))}
              >
                Retry
              </Button>
            </div>
          )}
        </div>

        {/* Table Content */}
        {loading ? (
          <div className="p-6 flex flex-col gap-3">
            {[0, 1, 2, 3, 4].map((idx) => (
              <Skeleton key={idx} className="h-11 w-full" />
            ))}
          </div>
        ) : items.length === 0 ? (
          hasActiveFilters ? (
            <EmptyState
              icon="search_off"
              title="No matching transactions"
              description="Try adjusting your search keyword, category, method, or date range."
              actionLabel="Reset Filters"
              onAction={handleReset}
            />
          ) : (
            <EmptyState
              icon="receipt_long"
              title="No transactions recorded yet"
              description="Create your first income or expense transaction to build your RupeeFlow ledger."
              actionLabel="Add Expense"
              onAction={() => dispatch(openCreateTransactionModal('expense'))}
            />
          )
        ) : (
          <div className="sm:overflow-x-auto">
            <table className="w-full text-left border-collapse block sm:table">
              <thead className="hidden sm:table-header-group bg-surface border-b border-outline-variant">
                <tr>
                  <th scope="col" className="px-4 py-3 text-on-surface-variant uppercase">
                    <span className="font-label text-label-md">Title</span>
                  </th>
                  <th scope="col" className="px-4 py-3 text-on-surface-variant uppercase">
                    <span className="font-label text-label-md">Category</span>
                  </th>
                  <th scope="col" className="px-4 py-3 text-on-surface-variant uppercase">
                    <span className="font-label text-label-md">Method</span>
                  </th>
                  <th
                    scope="col"
                    aria-sort={
                      filters.sortBy === 'date'
                        ? filters.sortOrder === 'asc'
                          ? 'ascending'
                          : 'descending'
                        : 'none'
                    }
                    className="px-4 py-3 text-on-surface-variant uppercase"
                  >
                    <button
                      type="button"
                      onClick={() => handleSortHeaderClick('date')}
                      className="inline-flex items-center gap-1 font-label text-label-md uppercase hover:text-on-surface cursor-pointer"
                    >
                      <span>Date</span>
                      {filters.sortBy === 'date' && (
                        <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                          {filters.sortOrder === 'asc' ? 'arrow_upward' : 'arrow_downward'}
                        </span>
                      )}
                    </button>
                  </th>
                  <th
                    scope="col"
                    aria-sort={
                      filters.sortBy === 'amountPaise'
                        ? filters.sortOrder === 'asc'
                          ? 'ascending'
                          : 'descending'
                        : 'none'
                    }
                    className="px-4 py-3 text-on-surface-variant uppercase text-right"
                  >
                    <button
                      type="button"
                      onClick={() => handleSortHeaderClick('amountPaise')}
                      className="inline-flex items-center justify-end gap-1 font-label text-label-md uppercase hover:text-on-surface cursor-pointer"
                    >
                      <span>Amount</span>
                      {filters.sortBy === 'amountPaise' && (
                        <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                          {filters.sortOrder === 'asc' ? 'arrow_upward' : 'arrow_downward'}
                        </span>
                      )}
                    </button>
                  </th>
                  <th scope="col" className="px-4 py-3 text-on-surface-variant uppercase text-right">
                    <span className="font-label text-label-md">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="block sm:table-row-group divide-y divide-outline-variant">
                {items.map((tx) => {
                  const displayTitle = tx.title?.trim() || tx.category?.name || 'Transaction';
                  const isIncome = tx.type === 'income';

                  return (
                    <tr
                      key={tx.id}
                      className="block sm:table-row p-4 sm:p-0 hover:bg-surface transition-colors duration-state-change ease-state-change"
                    >
                      <td className="flex items-center justify-between gap-2 pb-1.5 sm:table-cell sm:px-4 sm:py-3 text-on-surface">
                        <span className="sm:hidden font-label text-label-md text-on-surface-variant">
                          Title
                        </span>
                        <button
                          type="button"
                          onClick={() => dispatch(openDetailModal(tx))}
                          className="font-body text-body-md text-right sm:text-left text-on-surface hover:text-primary focus-visible:outline-none focus-visible:underline cursor-pointer truncate max-w-[65%] sm:max-w-none"
                        >
                          {displayTitle}
                        </button>
                      </td>
                      <td className="flex items-center justify-between gap-2 py-1 sm:table-cell sm:px-4 sm:py-3">
                        <span className="sm:hidden font-label text-label-md text-on-surface-variant">
                          Category
                        </span>
                        <CategoryBadge category={tx.category} />
                      </td>
                      <td className="flex items-center justify-between gap-2 py-1 sm:table-cell sm:px-4 sm:py-3 text-on-surface-variant whitespace-nowrap">
                        <span className="sm:hidden font-label text-label-md text-on-surface-variant">
                          Method
                        </span>
                        <span className="font-body text-body-sm">
                          {tx.paymentMethod || '—'}
                        </span>
                      </td>
                      <td className="flex items-center justify-between gap-2 py-1 sm:table-cell sm:px-4 sm:py-3 text-on-surface-variant tabular-nums whitespace-nowrap">
                        <span className="sm:hidden font-label text-label-md text-on-surface-variant">
                          Date
                        </span>
                        <span className="font-body text-body-md">{formatDisplayDate(tx.date)}</span>
                      </td>
                      <td
                        className={[
                          'flex items-center justify-between gap-2 py-1 sm:table-cell sm:px-4 sm:py-3 sm:text-right font-semibold tabular-nums whitespace-nowrap',
                          isIncome ? 'text-on-income-container' : 'text-on-expense-container',
                        ].join(' ')}
                      >
                        <span className="sm:hidden font-label text-label-md text-on-surface-variant font-semibold">
                          Amount
                        </span>
                        <span className="font-body text-body-md">
                          {formatInrFromPaise(tx.amountPaise, { type: tx.type })}
                        </span>
                      </td>
                      <td className="flex items-center justify-between gap-2 pt-1.5 sm:table-cell sm:px-4 sm:py-3 sm:text-right whitespace-nowrap">
                        <span className="sm:hidden font-label text-label-md text-on-surface-variant">
                          Actions
                        </span>
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            aria-label={`View ${displayTitle}`}
                            onClick={() => dispatch(openDetailModal(tx))}
                            className="inline-flex items-center justify-center w-8 h-8 rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-subtle cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                              visibility
                            </span>
                          </button>
                          <button
                            type="button"
                            aria-label={`Edit ${displayTitle}`}
                            onClick={() => dispatch(openEditTransactionModal(tx))}
                            className="inline-flex items-center justify-center w-8 h-8 rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-subtle cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                              edit
                            </span>
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete ${displayTitle}`}
                            onClick={() => dispatch(openDeleteConfirm(tx))}
                            className="inline-flex items-center justify-center w-8 h-8 rounded text-on-surface-variant hover:text-on-expense-container hover:bg-expense-container cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                              delete
                            </span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Controls */}
        {pagination.totalItems > 0 && (
          <div className="px-4 sm:px-6 py-3.5 bg-surface border-t border-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
              Showing <strong className="text-on-surface">{startEntry}</strong>–
              <strong className="text-on-surface">{endEntry}</strong> of{' '}
              <strong className="text-on-surface">{pagination.totalItems}</strong>
            </p>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={!pagination.hasPrevPage}
                onClick={() => dispatch(setTransactionFilters({ page: pagination.page - 1 }))}
              >
                Previous
              </Button>
              <span className="font-label text-label-md text-on-surface-variant px-2 tabular-nums">
                Page {pagination.page} of {Math.max(1, pagination.totalPages)}
              </span>
              <Button
                variant="secondary"
                size="sm"
                disabled={!pagination.hasNextPage}
                onClick={() => dispatch(setTransactionFilters({ page: pagination.page + 1 }))}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
