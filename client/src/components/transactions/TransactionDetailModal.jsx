import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  clearSelectedTransaction,
  fetchTransactionById,
} from '../../store/slices/transactionSlice.js';
import {
  closeDetailModal,
  openDeleteConfirm,
  openEditTransactionModal,
} from '../../store/slices/uiSlice.js';
import { formatInrFromPaise } from '../../utils/formatCurrency.js';
import { formatDateTimeDisplay, formatDisplayDate } from '../../utils/formatDate.js';
import { Button } from '../common/Button.jsx';
import { Modal } from '../common/Modal.jsx';
import { CategoryBadge } from './CategoryBadge.jsx';
import { CorrectionPreview } from './CorrectionPreview.jsx';
import { fetchCorrectionHistoryApi } from '../../services/transactionService.js';

export function TransactionDetailModal() {
  const dispatch = useDispatch();
  const initialTx = useSelector((state) => state.ui.detailTransaction);
  const selectedTx = useSelector((state) => state.transactions.selectedTransaction);
  const detailLoading = useSelector((state) => state.transactions.detailLoading);
  const categories = useSelector(state => state.categories.items);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [history, setHistory] = useState(null);
  const [historyError, setHistoryError] = useState('');
  const [historyAttempt, setHistoryAttempt] = useState(0);

  const tx =
    selectedTx && initialTx && selectedTx.id === initialTx.id ? selectedTx : initialTx;

  useEffect(() => {
    if (initialTx?.id) {
      dispatch(fetchTransactionById(initialTx.id));
    }
    return () => {
      dispatch(clearSelectedTransaction());
    };
  }, [initialTx?.id, dispatch]);

  useEffect(() => {
    setHistoryOpen(false);
    setHistory(null);
    setHistoryError('');
  }, [initialTx?.id]);

  useEffect(() => {
    if (!historyOpen || !initialTx?.id) return undefined;
    let active = true;
    setHistory(null);
    setHistoryError('');
    fetchCorrectionHistoryApi(initialTx.id).then(result => {
      if (active) setHistory(result);
    }).catch(err => { if (active) setHistoryError(err.message || 'Could not load history.'); });
    return () => { active = false; };
  }, [historyOpen, initialTx?.id, historyAttempt]);

  const handleClose = () => {
    dispatch(closeDetailModal());
    dispatch(clearSelectedTransaction());
  };

  if (!tx) return null;

  const isIncome = tx.type === 'income';
  const displayTitle = tx.title?.trim() || tx.category?.name || 'Transaction';

  return (
    <Modal
      isOpen={Boolean(initialTx)}
      onClose={handleClose}
      title="Transaction Details"
      footer={
        <>
          <Button
            variant="danger"
            onClick={() => {
              handleClose();
              dispatch(openDeleteConfirm(tx));
            }}
          >
            Delete
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              handleClose();
              dispatch(openEditTransactionModal(tx));
            }}
          >
            Correct Transaction
          </Button>
          <Button variant="primary" onClick={handleClose}>
            Done
          </Button>
        </>
      }
    >
      <div className="p-6 flex flex-col gap-5">
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-outline-variant">
          <div className="min-w-0">
            <h3 className="font-headline text-title-lg text-on-surface break-words">
              {displayTitle}
            </h3>
            <div className="flex flex-wrap items-center gap-2 mt-2">
              <CategoryBadge category={tx.category} />
              <span
                className={[
                  'inline-flex items-center px-2.5 py-0.5 rounded-full font-label text-label-md capitalize',
                  isIncome
                    ? 'bg-income-container text-on-income-container'
                    : 'bg-expense-container text-on-expense-container',
                ].join(' ')}
              >
                {tx.type}
              </span>
            </div>
          </div>

          <p
            className={[
              'font-headline text-headline-md tabular-nums shrink-0',
              isIncome ? 'text-on-income-container' : 'text-on-expense-container',
            ].join(' ')}
          >
            {formatInrFromPaise(tx.amountPaise, { type: tx.type })}
          </p>
        </div>

        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <dt className="font-label text-label-md text-on-surface-variant">Date</dt>
            <dd className="font-body text-body-md text-on-surface tabular-nums mt-0.5">
              {formatDisplayDate(tx.date)}
            </dd>
          </div>
          <div>
            <dt className="font-label text-label-md text-on-surface-variant">Payment Method</dt>
            <dd className="font-body text-body-md text-on-surface mt-0.5">
              {tx.paymentMethod || 'Not specified'}
            </dd>
          </div>
          {tx.createdAt && (
            <div>
              <dt className="font-label text-label-md text-on-surface-variant">Recorded On</dt>
              <dd className="font-body text-body-sm text-on-surface tabular-nums mt-0.5">
                {formatDateTimeDisplay(tx.createdAt)}
              </dd>
            </div>
          )}
          {tx.updatedAt && (
            <div>
              <dt className="font-label text-label-md text-on-surface-variant">Last Updated</dt>
              <dd className="font-body text-body-sm text-on-surface tabular-nums mt-0.5">
                {formatDateTimeDisplay(tx.updatedAt)}
              </dd>
            </div>
          )}
        </dl>

        <div>
          <p className="font-label text-label-md text-on-surface-variant">Note</p>
          <p className="font-body text-body-md text-on-surface mt-1 bg-surface rounded border border-outline-variant px-3.5 py-2.5 break-words">
            {tx.note?.trim() || 'No note provided.'}
          </p>
        </div>

        {detailLoading && (
          <p className="font-body text-body-sm text-on-surface-variant">Refreshing details...</p>
        )}
        <button type="button" aria-expanded={historyOpen} onClick={() => setHistoryOpen(!historyOpen)}
          className="min-h-11 self-start rounded-xl px-3 font-label text-label-lg text-primary focus-visible:ring-2 focus-visible:ring-primary">
          {historyOpen ? 'Hide correction history' : 'View correction history'}
        </button>
        {historyOpen && <section aria-label="Correction history" className="space-y-3">
          {historyError ? <div role="alert">{historyError} <Button variant="secondary" onClick={() => setHistoryAttempt(n => n + 1)}>Retry</Button></div>
            : !history ? <p role="status">Loading correction history…</p>
            : !history.length ? <p>No corrections yet.</p>
            : history.map((entry, index) => <article key={entry.at + '-' + index} className="rounded-xl border border-outline-variant">
              <p className="px-4 pt-4 font-label text-label-lg">Corrected {formatDateTimeDisplay(entry.at)}</p>
              <CorrectionPreview before={entry.before} after={entry.after} categories={categories} />
            </article>)}
        </section>}
      </div>
    </Modal>
  );
}
