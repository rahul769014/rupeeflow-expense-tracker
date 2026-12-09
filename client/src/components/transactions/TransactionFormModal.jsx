import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { fetchCategories } from '../../store/slices/categorySlice.js';
import {
  clearTransactionMutationError,
  createTransaction,
  updateTransaction,
} from '../../store/slices/transactionSlice.js';
import { closeTransactionModal, showToast } from '../../store/slices/uiSlice.js';
import { paiseToDecimalInput } from '../../utils/formatCurrency.js';
import { getTodayDateInputValue, toDateInputValue } from '../../utils/formatDate.js';
import { validateTransactionForm } from '../../utils/transactionValidation.js';
import { Button } from '../common/Button.jsx';
import { Modal } from '../common/Modal.jsx';
import { StatusBanner } from '../common/StatusBanner.jsx';

export function TransactionFormModal() {
  const dispatch = useDispatch();
  const { isOpen, mode, initialType, transaction } = useSelector(
    (state) => state.ui.transactionModal
  );
  const { items: categories, loaded: categoriesLoaded } = useSelector((state) => state.categories);
  const { mutating, mutationError, mutationFieldErrors } = useSelector(
    (state) => state.transactions
  );

  const [type, setType] = useState('expense');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [date, setDate] = useState(getTodayDateInputValue());
  const [paymentMethod, setPaymentMethod] = useState('');
  const [note, setNote] = useState('');
  const [localErrors, setLocalErrors] = useState({});

  useEffect(() => {
    if (isOpen && !categoriesLoaded) {
      dispatch(fetchCategories());
    }
  }, [isOpen, categoriesLoaded, dispatch]);

  useEffect(() => {
    if (!isOpen) return;

    dispatch(clearTransactionMutationError());
    setLocalErrors({});

    if (mode === 'edit' && transaction) {
      setType(transaction.type || 'expense');
      setTitle(transaction.title || '');
      setAmount(paiseToDecimalInput(transaction.amountPaise));
      setCategoryId(transaction.category?.id || '');
      setDate(toDateInputValue(transaction.date) || getTodayDateInputValue());
      setPaymentMethod(transaction.paymentMethod || '');
      setNote(transaction.note || '');
    } else {
      setType(initialType === 'income' ? 'income' : 'expense');
      setTitle('');
      setAmount('');
      setCategoryId('');
      setDate(getTodayDateInputValue());
      setPaymentMethod('');
      setNote('');
    }
  }, [isOpen, mode, initialType, transaction, dispatch]);

  const filteredCategories = useMemo(
    () => categories.filter((cat) => cat.type === type),
    [categories, type]
  );

  const handleClose = useCallback(() => {
    dispatch(clearTransactionMutationError());
    dispatch(closeTransactionModal());
  }, [dispatch]);

  const handleTypeSwitch = (nextType) => {
    if (nextType === type) return;
    setType(nextType);
    setCategoryId('');
    setLocalErrors((prev) => ({ ...prev, type: '', categoryId: '' }));
  };

  const getFieldError = (field) =>
    localErrors[field] || mutationFieldErrors.find((err) => err.field === field)?.message || '';

  const handleSubmit = async (event) => {
    event.preventDefault();
    const validationErrors = validateTransactionForm(
      { type, title, amount, categoryId, date, paymentMethod, note },
      categories
    );
    setLocalErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) return;

    const cleanAmount = amount.trim();

    if (mode === 'edit' && transaction) {
      const updates = {
        type,
        title: title.trim(),
        amount: cleanAmount,
        categoryId,
        date,
        paymentMethod: paymentMethod || '',
        note: note.trim(),
      };

      const result = await dispatch(updateTransaction({ id: transaction.id, updates }));
      if (updateTransaction.fulfilled.match(result)) {
        dispatch(showToast({ type: 'success', message: 'Transaction updated successfully.' }));
        handleClose();
      }
      return;
    }

    const payload = {
      type,
      title: title.trim(),
      amount: cleanAmount,
      categoryId,
      date,
      note: note.trim(),
    };
    if (paymentMethod) {
      payload.paymentMethod = paymentMethod;
    }

    const result = await dispatch(createTransaction(payload));
    if (createTransaction.fulfilled.match(result)) {
      dispatch(showToast({ type: 'success', message: 'Transaction saved successfully.' }));
      handleClose();
    }
  };

  const formId = useId();
  const titleInputId = `${formId}-title`;
  const amountInputId = `${formId}-amount`;
  const categorySelectId = `${formId}-category`;
  const dateInputId = `${formId}-date`;
  const methodSelectId = `${formId}-method`;
  const noteInputId = `${formId}-note`;

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title={mode === 'edit' ? 'Edit Transaction' : 'Add Transaction'}
      footer={
        <>
          <Button variant="secondary" onClick={handleClose} disabled={mutating}>
            Cancel
          </Button>
          <Button type="submit" form={formId} loading={mutating}>
            {mutating
              ? 'Saving...'
              : mode === 'edit'
                ? 'Update Transaction'
                : 'Save Transaction'}
          </Button>
        </>
      }
    >
      <form id={formId} className="p-6 flex flex-col gap-4" onSubmit={handleSubmit} noValidate>
        <StatusBanner variant="error" message={mutationError} />

        {/* Segmented Toggle Switch: Expense vs Income */}
        <div
          role="radiogroup"
          aria-label="Transaction type"
          className="grid grid-cols-2 gap-1.5 p-1 rounded bg-surface-subtle border border-outline-variant"
        >
          <button
            type="button"
            role="radio"
            aria-checked={type === 'expense'}
            onClick={() => handleTypeSwitch('expense')}
            className={[
              'py-2 px-4 rounded font-label text-label-lg transition-colors duration-state-change cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30',
              type === 'expense'
                ? 'bg-expense-container text-on-expense-container border border-expense/30 shadow-sm'
                : 'text-on-surface-variant hover:text-on-surface',
            ].join(' ')}
          >
            Expense
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={type === 'income'}
            onClick={() => handleTypeSwitch('income')}
            className={[
              'py-2 px-4 rounded font-label text-label-lg transition-colors duration-state-change cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30',
              type === 'income'
                ? 'bg-income-container text-on-income-container border border-income/30 shadow-sm'
                : 'text-on-surface-variant hover:text-on-surface',
            ].join(' ')}
          >
            Income
          </button>
        </div>

        {/* Title (Optional) */}
        <div className="flex flex-col gap-1.5">
          <label htmlFor={titleInputId} className="font-label text-label-md text-on-surface">
            Title <span className="text-on-surface-variant font-normal">(Optional)</span>
          </label>
          <input
            id={titleInputId}
            type="text"
            name="title"
            value={title}
            maxLength={120}
            placeholder="e.g., Grocery run, Monthly salary"
            aria-invalid={Boolean(getFieldError('title'))}
            onChange={(e) => {
              setTitle(e.target.value);
              if (localErrors.title) setLocalErrors((prev) => ({ ...prev, title: '' }));
            }}
            className={[
              'w-full rounded border bg-surface-card px-3.5 py-2.5 font-body text-body-md text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:ring-2',
              getFieldError('title')
                ? 'border-expense focus:border-expense focus:ring-expense/20'
                : 'border-outline-variant focus:border-primary focus:ring-primary/20',
            ].join(' ')}
          />
          {getFieldError('title') && (
            <p role="alert" className="font-body text-body-sm text-on-expense-container">
              {getFieldError('title')}
            </p>
          )}
        </div>

        {/* Amount (with ₹ prefix) & Category */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor={amountInputId} className="font-label text-label-md text-on-surface">
              Amount
            </label>
            <div className="relative flex items-center">
              <span
                className="absolute left-3.5 font-label text-label-lg text-on-surface-variant pointer-events-none"
                aria-hidden="true"
              >
                ₹
              </span>
              <input
                id={amountInputId}
                type="text"
                name="amount"
                inputMode="decimal"
                placeholder="0.00"
                value={amount}
                aria-invalid={Boolean(getFieldError('amount'))}
                onChange={(e) => {
                  setAmount(e.target.value);
                  if (localErrors.amount) setLocalErrors((prev) => ({ ...prev, amount: '' }));
                }}
                className={[
                  'w-full rounded border bg-surface-card pl-8 pr-3.5 py-2.5 font-body text-body-md text-on-surface tabular-nums placeholder:text-on-surface-variant focus:outline-none focus:ring-2',
                  getFieldError('amount')
                    ? 'border-expense focus:border-expense focus:ring-expense/20'
                    : 'border-outline-variant focus:border-primary focus:ring-primary/20',
                ].join(' ')}
              />
            </div>
            {getFieldError('amount') && (
              <p role="alert" className="font-body text-body-sm text-on-expense-container">
                {getFieldError('amount')}
              </p>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor={categorySelectId} className="font-label text-label-md text-on-surface">
              Category
            </label>
            <select
              id={categorySelectId}
              name="categoryId"
              value={categoryId}
              aria-invalid={Boolean(getFieldError('categoryId'))}
              onChange={(e) => {
                setCategoryId(e.target.value);
                if (localErrors.categoryId) {
                  setLocalErrors((prev) => ({ ...prev, categoryId: '' }));
                }
              }}
              className={[
                'w-full rounded border bg-surface-card px-3.5 py-2.5 font-body text-body-md text-on-surface focus:outline-none focus:ring-2',
                getFieldError('categoryId')
                  ? 'border-expense focus:border-expense focus:ring-expense/20'
                  : 'border-outline-variant focus:border-primary focus:ring-primary/20',
              ].join(' ')}
            >
              <option value="">Select category</option>
              {filteredCategories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
            {getFieldError('categoryId') && (
              <p role="alert" className="font-body text-body-sm text-on-expense-container">
                {getFieldError('categoryId')}
              </p>
            )}
          </div>
        </div>

        {/* Date Picker & Optional Payment Method */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor={dateInputId} className="font-label text-label-md text-on-surface">
              Date
            </label>
            <input
              id={dateInputId}
              type="date"
              name="date"
              value={date}
              aria-invalid={Boolean(getFieldError('date'))}
              onChange={(e) => {
                setDate(e.target.value);
                if (localErrors.date) setLocalErrors((prev) => ({ ...prev, date: '' }));
              }}
              className={[
                'w-full rounded border bg-surface-card px-3.5 py-2.5 font-body text-body-md text-on-surface tabular-nums focus:outline-none focus:ring-2',
                getFieldError('date')
                  ? 'border-expense focus:border-expense focus:ring-expense/20'
                  : 'border-outline-variant focus:border-primary focus:ring-primary/20',
              ].join(' ')}
            />
            {getFieldError('date') && (
              <p role="alert" className="font-body text-body-sm text-on-expense-container">
                {getFieldError('date')}
              </p>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor={methodSelectId} className="font-label text-label-md text-on-surface">
              Payment Method <span className="text-on-surface-variant font-normal">(Optional)</span>
            </label>
            <select
              id={methodSelectId}
              name="paymentMethod"
              value={paymentMethod}
              aria-invalid={Boolean(getFieldError('paymentMethod'))}
              onChange={(e) => {
                setPaymentMethod(e.target.value);
                if (localErrors.paymentMethod) {
                  setLocalErrors((prev) => ({ ...prev, paymentMethod: '' }));
                }
              }}
              className="w-full rounded border border-outline-variant bg-surface-card px-3.5 py-2.5 font-body text-body-md text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            >
              <option value="">Not specified</option>
              <option value="Digital / UPI">Digital / UPI</option>
              <option value="Cash">Cash</option>
            </select>
          </div>
        </div>

        {/* Optional Note */}
        <div className="flex flex-col gap-1.5">
          <label htmlFor={noteInputId} className="font-label text-label-md text-on-surface">
            Note <span className="text-on-surface-variant font-normal">(Optional)</span>
          </label>
          <input
            id={noteInputId}
            type="text"
            name="note"
            maxLength={500}
            value={note}
            placeholder="Add a short note..."
            aria-invalid={Boolean(getFieldError('note'))}
            onChange={(e) => {
              setNote(e.target.value);
              if (localErrors.note) setLocalErrors((prev) => ({ ...prev, note: '' }));
            }}
            className={[
              'w-full rounded border bg-surface-card px-3.5 py-2.5 font-body text-body-md text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:ring-2',
              getFieldError('note')
                ? 'border-expense focus:border-expense focus:ring-expense/20'
                : 'border-outline-variant focus:border-primary focus:ring-primary/20',
            ].join(' ')}
          />
          {getFieldError('note') && (
            <p role="alert" className="font-body text-body-sm text-on-expense-container">
              {getFieldError('note')}
            </p>
          )}
        </div>
      </form>
    </Modal>
  );
}
