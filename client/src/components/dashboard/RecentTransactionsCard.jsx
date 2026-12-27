import { useMemo, useState } from 'react';
import { useDispatch } from 'react-redux';
import { Link } from 'react-router-dom';
import { openCreateTransactionModal, openDeleteConfirm, openDetailModal, openEditTransactionModal } from '../../store/slices/uiSlice.js';
import { getCategoryStyle } from '../../utils/categoryStyles.js';
import { formatDisplayDate } from '../../utils/formatDate.js';
import { Button } from '../common/Button.jsx';
import { EmptyState } from '../common/EmptyState.jsx';
import { Modal } from '../common/Modal.jsx';
import { Skeleton } from '../common/Skeleton.jsx';
import { MoneyAmount } from '../common/MoneyAmount.jsx';

const ACTIONS = [
  { label: 'View', icon: 'visibility', action: openDetailModal },
  { label: 'Correct transaction', icon: 'edit', action: openEditTransactionModal },
  { label: 'Delete', icon: 'delete', action: openDeleteConfirm },
];

export function RecentTransactionsCard({ transactions = [], categories = [], loading, amountsVisible = true, onReveal }) {
  const dispatch = useDispatch();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [pending, setPending] = useState(null);
  const filtered = useMemo(() => !amountsVisible ? transactions : transactions.filter(tx => {
    const query = search.trim().toLowerCase();
    return (!query || [tx.title, tx.note, tx.category?.name].some(value => value?.toLowerCase().includes(query))) &&
      (category === 'all' || tx.category?.id === category);
  }), [transactions, search, category, amountsVisible]);

  function act(action, tx) {
    if (!amountsVisible) { setPending({ action, tx }); return; }
    dispatch(action(tx));
  }
  function revealAndContinue() {
    if (!pending) return;
    onReveal?.();
    dispatch(pending.action(pending.tx));
    setPending(null);
  }

  return (
    <section aria-label="Recent transactions" aria-busy={loading}
      className="min-w-0 overflow-hidden rounded-2xl border border-outline-variant bg-surface-card shadow-card">
      <header className="flex flex-wrap items-center justify-between gap-2 p-4 sm:p-6">
        <div><h2 className="font-headline text-title-lg text-on-surface">Recent Transactions</h2>
          <p className="font-body text-body-sm text-on-surface-variant">Latest entries across all months</p></div>
        <Link to="/transactions" className="font-label text-label-lg text-primary hover:text-primary-hover">View all</Link>
      </header>
      {amountsVisible && <div className="flex flex-col gap-2 px-4 pb-4 sm:flex-row sm:px-6">
        <input type="search" aria-label="Search recent transactions" placeholder="Search recent entries"
          value={search} onChange={e => setSearch(e.target.value)}
          className="min-h-11 min-w-0 flex-1 rounded-xl border border-outline-variant bg-surface px-3 font-body text-body-sm" />
        <select aria-label="Filter recent transactions by category" value={category} onChange={e => setCategory(e.target.value)}
          className="min-h-11 rounded-xl border border-outline-variant bg-surface py-2 pl-3 pr-8 font-body text-body-sm">
          <option value="all">All categories</option>
          {categories.map(cat => <option key={cat.id} value={cat.id}>{cat.name}</option>)}
        </select>
      </div>}
      {loading ? <div role="status" className="space-y-3 p-6"><span className="sr-only">Loading recent transactions</span>
        {[0, 1, 2].map(i => <Skeleton key={i} className="h-12 w-full" />)}</div>
      : !transactions.length ? <EmptyState icon="receipt_long" title="No transactions yet"
          description="Add income or an expense to start tracking." actionLabel="Add Expense"
          onAction={() => dispatch(openCreateTransactionModal('expense'))} />
      : !filtered.length ? <EmptyState icon="search_off" title="No matching recent entries"
          description="Try a different search or view all transactions." actionLabel="Clear filters"
          onAction={() => { setSearch(''); setCategory('all'); }} />
      : <ul className="divide-y divide-outline-variant border-t border-outline-variant">
        {filtered.map(tx => {
          const title = tx.title?.trim() || tx.category?.name || 'Transaction';
          const style = getCategoryStyle(tx.category || { type: tx.type });
          return <li key={tx.id} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:flex-nowrap sm:px-6">
            <span aria-hidden="true" className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${amountsVisible ? style.badgeClass : 'bg-surface-subtle text-on-surface-variant'}`}>
              <span className="material-symbols-outlined text-title-lg">{amountsVisible ? style.icon : 'receipt_long'}</span>
            </span>
            <div className="min-w-0 flex-1">
              <p className="break-words font-label text-label-lg text-on-surface">{amountsVisible ? title : 'Transaction'}</p>
              <p className="font-body text-body-sm capitalize text-on-surface-variant">
                {amountsVisible ? (tx.category?.name || tx.type) : tx.type} · {formatDisplayDate(tx.date)}
              </p>
            </div>
            <span className={`font-label text-label-lg ${tx.type === 'income' ? 'text-on-income-container' : 'text-on-expense-container'}`}>
              <MoneyAmount paise={tx.amountPaise} type={tx.type} visible={amountsVisible} />
            </span>
            <div className="flex w-full justify-end gap-1 sm:w-auto">
              {ACTIONS.map(({ label, icon, action }) => <button key={label} type="button"
                aria-label={amountsVisible ? `${label} ${title}` : `${label} ${tx.type} transaction on ${formatDisplayDate(tx.date)}`}
                onClick={() => act(action, tx)} className="grid h-10 w-10 place-items-center rounded-lg text-on-surface-variant hover:bg-surface-subtle">
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">{icon}</span>
              </button>)}
            </div>
          </li>;
        })}
      </ul>}
      <Modal isOpen={Boolean(pending)} onClose={() => setPending(null)} title="Show transaction details?"
        footer={<><Button variant="secondary" onClick={() => setPending(null)}>Cancel</Button>
          <Button onClick={revealAndContinue}>Show amounts and continue</Button></>}>
        <p className="p-6 font-body text-body-md text-on-surface-variant">This will reveal financial amounts on Home so you can view or change this transaction.</p>
      </Modal>
    </section>
  );
}
