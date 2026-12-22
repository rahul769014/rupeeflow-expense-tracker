import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { deleteTransaction, restoreTransaction } from '../../store/slices/transactionSlice.js';
import { closeDeleteConfirm, showToast } from '../../store/slices/uiSlice.js';
import { formatInrFromPaise } from '../../utils/formatCurrency.js';
import { formatDisplayDate } from '../../utils/formatDate.js';
import { Button } from '../common/Button.jsx';
import { Modal } from '../common/Modal.jsx';

export function ConfirmDialog() {
  const dispatch = useDispatch();
  const tx = useSelector((state) => state.ui.deleteConfirmTransaction);
  const { mutating, deletingId, lastRestoredId } = useSelector((state) => state.transactions);
  const [undo, setUndo] = useState(null);
  const [restoring, setRestoring] = useState(false);
  useEffect(() => {
    if (undo?.id === lastRestoredId) setUndo(null);
  }, [undo, lastRestoredId]);

  const isDeleting = mutating && deletingId === tx?.id;

  const handleClose = () => {
    if (isDeleting) return;
    dispatch(closeDeleteConfirm());
  };

  const handleConfirmDelete = async () => {
    if (!tx?.id) return;
    const result = await dispatch(deleteTransaction({ id: tx.id, revision: tx.revision ?? 0 }));
    if (deleteTransaction.fulfilled.match(result)) {
      setUndo({ id: tx.id, revision: result.payload.revision });
      dispatch(showToast({ type: 'success', message: 'Moved to Recently Deleted.' }));
      dispatch(closeDeleteConfirm());
    } else {
      dispatch(
        showToast({
          type: 'error',
          message: result.payload?.message || 'Failed to delete transaction.',
        })
      );
    }
  };

  const handleUndo = async () => {
    if (!undo || restoring) return;
    setRestoring(true);
    const result = await dispatch(restoreTransaction(undo));
    setRestoring(false);
    if (restoreTransaction.fulfilled.match(result)) {
      setUndo(null);
      dispatch(showToast({ type: 'success', message: 'Transaction restored.' }));
    } else {
      dispatch(showToast({ type: 'error', message: result.payload?.message || 'Could not restore transaction.' }));
    }
  };

  const displayTitle = tx?.title?.trim() || tx?.category?.name || 'this transaction';

  return (
    <>
    {undo && <div role="status" className="fixed bottom-20 right-4 z-30 flex flex-wrap items-center gap-3 rounded-xl border border-outline-variant bg-surface-card p-3 shadow-card sm:bottom-4">
      <span>Transaction moved to Recently Deleted.</span>
      <Button variant="secondary" onClick={handleUndo} loading={restoring}>Undo</Button>
      <button type="button" aria-label="Dismiss undo notice" onClick={() => setUndo(null)} className="min-h-11 px-2 text-primary">Dismiss</button>
    </div>}
    {tx && (
    <Modal
      isOpen={Boolean(tx)}
      onClose={handleClose}
      title="Delete Transaction"
      maxWidthClass="max-w-md"
      footer={
        <>
          <Button variant="secondary" onClick={handleClose} disabled={isDeleting}>
            Cancel
          </Button>
          <Button variant="danger" loading={isDeleting} onClick={handleConfirmDelete}>
            {isDeleting ? 'Deleting...' : 'Delete'}
          </Button>
        </>
      }
    >
      <div className="p-6 flex items-start gap-4">
        <span className="w-10 h-10 rounded-full bg-expense-container text-on-expense-container flex items-center justify-center shrink-0">
          <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
            delete
          </span>
        </span>
        <div className="flex flex-col gap-1.5 min-w-0">
          <p className="font-body text-body-md text-on-surface">
            Are you sure you want to delete{' '}
            <strong className="font-semibold">{displayTitle}</strong>?
          </p>
          <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
            {formatInrFromPaise(tx.amountPaise, { type: tx.type })} · {formatDisplayDate(tx.date)}
          </p>
          <p className="font-body text-body-sm text-on-surface-variant">
            {tx.type === 'income' ? 'Your balance will decrease by this amount.' : 'Your balance will increase by this amount.'}
            {' '}You can undo or restore it from Recently Deleted for 30 days.
          </p>
        </div>
      </div>
    </Modal>)}
    </>
  );
}
