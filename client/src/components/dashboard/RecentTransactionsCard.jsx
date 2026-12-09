import { useMemo, useState } from 'react';
import { useDispatch } from 'react-redux';
import { Link } from 'react-router-dom';
import {
  openCreateTransactionModal,
  openDeleteConfirm,
  openDetailModal,
  openEditTransactionModal,
} from '../../store/slices/uiSlice.js';
import { formatInrFromPaise } from '../../utils/formatCurrency.js';
import { formatDisplayDate } from '../../utils/formatDate.js';
import { EmptyState } from '../common/EmptyState.jsx';
import { Skeleton } from '../common/Skeleton.jsx';
import { CategoryBadge } from '../transactions/CategoryBadge.jsx';

export function RecentTransactionsCard({ transactions = [], categories = [], loading }) {
  const dispatch = useDispatch();
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');

  const filteredTransactions = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return transactions.filter((tx) => {
      const titleText = (tx.title || '').toLowerCase();
      const noteText = (tx.note || '').toLowerCase();
      const catName = (tx.category?.name || '').toLowerCase();
      const matchesSearch =
        !query || titleText.includes(query) || noteText.includes(query) || catName.includes(query);
      const matchesCategory = categoryFilter === 'all' || tx.category?.id === categoryFilter;
      return matchesSearch && matchesCategory;
    });
  }, [transactions, searchQuery, categoryFilter]);

  return (
    <section
      id="recent-transactions"
      aria-label="Recent Transactions"
      className="bg-surface-card rounded-md border border-outline-variant shadow-sm overflow-hidden flex flex-col"
    >
      <div className="p-4 sm:p-6 border-b border-outline-variant flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-headline text-title-lg text-on-surface">Recent Transactions</h2>
          <Link
            to="/transactions"
            className="font-label text-label-md text-primary hover:text-primary-hover shrink-0"
          >
            View all →
          </Link>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="relative flex items-center sm:w-64">
            <span
              className="absolute left-3 text-on-surface-variant pointer-events-none flex items-center"
              aria-hidden="true"
            >
              <span className="material-symbols-outlined text-title-md">search</span>
            </span>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search recent..."
              aria-label="Search recent transactions"
              className="w-full rounded border border-outline-variant bg-surface pl-9 pr-3 py-2 font-body text-body-md text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:bg-surface-card focus:outline-none focus:ring-2 focus:ring-primary/20 transition-colors duration-state-change"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter recent transactions by category"
            className="rounded border border-outline-variant bg-surface-card pl-3 pr-9 py-2 font-body text-body-md text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
          >
            <option value="all">All Categories</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <div className="p-6 flex flex-col gap-3">
          {[0, 1, 2, 3].map((idx) => (
            <Skeleton key={idx} className="h-10 w-full" />
          ))}
        </div>
      ) : transactions.length === 0 ? (
        <EmptyState
          icon="receipt_long"
          title="No transactions yet"
          description="Add your first income or expense entry to start tracking your RupeeFlow ledger."
          actionLabel="Add Expense"
          onAction={() => dispatch(openCreateTransactionModal('expense'))}
        />
      ) : filteredTransactions.length === 0 ? (
        <EmptyState
          icon="search_off"
          title="No matching recent entries"
          description="Try clearing your search or checking the full Transactions page."
          actionLabel="Clear Filters"
          onAction={() => {
            setSearchQuery('');
            setCategoryFilter('all');
          }}
        />
      ) : (
        <div className="sm:overflow-x-auto">
          <table className="w-full text-left border-collapse block sm:table">
            <thead className="hidden sm:table-header-group bg-surface border-b border-outline-variant">
              <tr>
                <th scope="col" className="px-6 py-3.5 text-on-surface-variant uppercase">
                  <span className="font-label text-label-md">Title</span>
                </th>
                <th scope="col" className="px-6 py-3.5 text-on-surface-variant uppercase">
                  <span className="font-label text-label-md">Category</span>
                </th>
                <th scope="col" className="px-6 py-3.5 text-on-surface-variant uppercase">
                  <span className="font-label text-label-md">Date</span>
                </th>
                <th scope="col" className="px-6 py-3.5 text-on-surface-variant uppercase text-right">
                  <span className="font-label text-label-md">Amount</span>
                </th>
                <th scope="col" className="px-6 py-3.5 text-on-surface-variant uppercase text-right">
                  <span className="font-label text-label-md">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="block sm:table-row-group divide-y divide-outline-variant">
              {filteredTransactions.map((tx) => {
                const displayTitle = tx.title?.trim() || tx.category?.name || 'Transaction';
                const isIncome = tx.type === 'income';
                return (
                  <tr
                    key={tx.id}
                    className="block sm:table-row p-4 sm:p-0 hover:bg-surface transition-colors duration-state-change ease-state-change"
                  >
                    <td className="flex items-center justify-between gap-2 pb-1.5 sm:table-cell sm:px-4 sm:py-2.5 text-on-surface font-medium">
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
                    <td className="flex items-center justify-between gap-2 py-1 sm:table-cell sm:px-4 sm:py-2.5">
                      <span className="sm:hidden font-label text-label-md text-on-surface-variant">
                        Category
                      </span>
                      <CategoryBadge category={tx.category} />
                    </td>
                    <td className="flex items-center justify-between gap-2 py-1 sm:table-cell sm:px-4 sm:py-2.5 text-on-surface-variant tabular-nums whitespace-nowrap">
                      <span className="sm:hidden font-label text-label-md text-on-surface-variant">
                        Date
                      </span>
                      <span className="font-body text-body-md">{formatDisplayDate(tx.date)}</span>
                    </td>
                    <td
                      className={[
                        'flex items-center justify-between gap-2 py-1 sm:table-cell sm:px-4 sm:py-2.5 sm:text-right font-semibold tabular-nums whitespace-nowrap',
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
                    <td className="flex items-center justify-between gap-2 pt-1.5 sm:table-cell sm:px-4 sm:py-2.5 sm:text-right whitespace-nowrap">
                      <span className="sm:hidden font-label text-label-md text-on-surface-variant">
                        Actions
                      </span>
                      <div className="inline-flex items-center justify-end gap-1">
                        <button
                          type="button"
                          aria-label={`View ${displayTitle}`}
                          onClick={() => dispatch(openDetailModal(tx))}
                          className="inline-flex items-center justify-center w-8 h-8 rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-subtle transition-colors duration-state-change cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                            visibility
                          </span>
                        </button>
                        <button
                          type="button"
                          aria-label={`Edit ${displayTitle}`}
                          onClick={() => dispatch(openEditTransactionModal(tx))}
                          className="inline-flex items-center justify-center w-8 h-8 rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-subtle transition-colors duration-state-change cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                            edit
                          </span>
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${displayTitle}`}
                          onClick={() => dispatch(openDeleteConfirm(tx))}
                          className="inline-flex items-center justify-center w-8 h-8 rounded text-on-surface-variant hover:text-on-expense-container hover:bg-expense-container transition-colors duration-state-change cursor-pointer"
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
    </section>
  );
}
