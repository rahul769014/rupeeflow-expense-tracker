import { useEffect, useState } from 'react';
import { useDispatch } from 'react-redux';
import { fetchDeletedTransactionsApi } from '../../services/transactionService.js';
import { restoreTransaction } from '../../store/slices/transactionSlice.js';
import { showToast } from '../../store/slices/uiSlice.js';
import { formatDisplayDate } from '../../utils/formatDate.js';
import { Button } from '../common/Button.jsx';
import { MoneyAmount } from '../dashboard/MoneyAmount.jsx';

export function RecentlyDeleted({ visible }) {
  const dispatch = useDispatch();
  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [restoring, setRestoring] = useState(null);
  useEffect(() => {
    let active = true;
    setData(null);
    setError('');
    fetchDeletedTransactionsApi(page).then(result => { if (active) setData(result); })
      .catch(err => { if (active) setError(err.message || 'Could not load deleted transactions.'); });
    return () => { active = false; };
  }, [page, attempt]);

  async function restore(tx) {
    if (restoring) return;
    setRestoring(tx.id);
    const result = await dispatch(restoreTransaction({ id: tx.id, revision: tx.revision }));
    setRestoring(null);
    if (restoreTransaction.fulfilled.match(result)) {
      dispatch(showToast({ type: 'success', message: 'Transaction restored.' }));
      if (data.transactions.length === 1 && page > 1) setPage(page - 1);
      else setAttempt(n => n + 1);
    } else {
      setError(result.payload?.message || 'Could not restore transaction.');
    }
  }
  return <section aria-label="Recently Deleted" className="rounded-2xl border border-outline-variant bg-surface-card p-4 shadow-card sm:p-6">
    <h2 className="font-headline text-title-lg text-on-surface">Recently Deleted</h2>
    <p className="mt-1 text-body-sm text-on-surface-variant">Restore entries within 30 days of deletion. After that they are permanently removed.</p>
    {error && <div role="alert" className="my-3 text-on-expense-container">{error} <Button variant="secondary" onClick={() => setAttempt(n => n + 1)}>Retry</Button></div>}
    {!data && !error ? <p role="status" className="py-6">Loading deleted transactions…</p>
      : data && !data.transactions.length ? <p className="py-6">No recently deleted transactions.</p>
      : data && <ul className="mt-4 divide-y divide-outline-variant">
        {data.transactions.map(tx => <li key={tx.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
          <div className="min-w-0">
            <p className="font-label text-label-lg">{visible ? tx.title || tx.category?.name || 'Transaction' : 'Transaction'}</p>
            <p className="text-body-sm text-on-surface-variant">{tx.type} · Deleted {formatDisplayDate(tx.deletedAt)}</p>
            <MoneyAmount paise={tx.amountPaise} type={tx.type} visible={visible} />
          </div>
          <Button variant="secondary" loading={restoring === tx.id} disabled={Boolean(restoring)} onClick={() => restore(tx)}>Restore</Button>
        </li>)}
      </ul>}
    {data && data.pagination.totalPages > 1 && <div className="flex items-center gap-3">
      <Button variant="secondary" disabled={!data.pagination.hasPrevPage} onClick={() => setPage(page - 1)}>Previous</Button>
      <span>{page} / {data.pagination.totalPages}</span>
      <Button variant="secondary" disabled={!data.pagination.hasNextPage} onClick={() => setPage(page + 1)}>Next</Button>
    </div>}
  </section>;
}
