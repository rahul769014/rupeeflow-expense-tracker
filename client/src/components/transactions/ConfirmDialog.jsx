import { useDispatch, useSelector } from 'react-redux';
import { deleteTransaction } from '../../store/slices/transactionSlice.js';
import { closeDeleteConfirm, showToast } from '../../store/slices/uiSlice.js';
import { formatInrFromPaise } from '../../utils/formatCurrency.js';
import { formatDisplayDate } from '../../utils/formatDate.js';
import { Button } from '../common/Button.jsx';
import { Modal } from '../common/Modal.jsx';

export function ConfirmDialog() {
  const dispatch = useDispatch();
  const tx = useSelector((state) => state.ui.deleteConfirmTransaction);
  const { mutating, deletingId } = useSelector((state) => state.transactions);

  const isDeleting = mutating && deletingId === tx?.id;

  const handleClose = () => {
    if (isDeleting) return;
    dispatch(closeDeleteConfirm());
  };

  const handleConfirmDelete = async () => {
    if (!tx?.id) return;
    const result = await dispatch(deleteTransaction(tx.id));
    if (deleteTransaction.fulfilled.match(result)) {
      dispatch(showToast({ type: 'success', message: 'Transaction deleted successfully.' }));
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

  if (!tx) return null;

  const displayTitle = tx.title?.trim() || tx.category?.name || 'this transaction';

  return (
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
            This action cannot be undone and will immediately recalculate your balance.
          </p>
        </div>
      </div>
    </Modal>
  );
}
