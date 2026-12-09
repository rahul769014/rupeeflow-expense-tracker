const DECIMAL_AMOUNT_REGEX = /^\d+(?:\.\d{1,2})?$/;
const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const MAX_RUPEE_AMOUNT = 1000000000; // ₹100 Crore

/**
 * Validates the Add / Edit transaction form fields per API.md rules.
 * Keeps `amount` as a decimal string for exact BigInt parsing on the server.
 * @param {{
 *   type: 'income' | 'expense',
 *   title: string,
 *   amount: string,
 *   categoryId: string,
 *   date: string,
 *   paymentMethod: string,
 *   note: string,
 * }} values
 * @param {Array<{ id: string, type: string }>} [categories]
 * @returns {Record<string, string>}
 */
export function validateTransactionForm(values, categories = []) {
  const errors = {};
  const type = values.type;
  const trimmedTitle = (values.title || '').trim();
  const trimmedAmount = (values.amount || '').trim();
  const trimmedNote = (values.note || '').trim();

  if (type !== 'income' && type !== 'expense') {
    errors.type = 'Transaction type must be income or expense';
  }

  if (trimmedTitle.length > 120) {
    errors.title = 'Title must not exceed 120 characters';
  }

  if (!trimmedAmount) {
    errors.amount = 'Amount is required';
  } else if (!DECIMAL_AMOUNT_REGEX.test(trimmedAmount)) {
    errors.amount = 'Enter a valid positive amount with up to 2 decimal places';
  } else {
    const numericVal = Number(trimmedAmount);
    if (!Number.isFinite(numericVal) || numericVal <= 0) {
      errors.amount = 'Amount must be greater than ₹0';
    } else if (numericVal > MAX_RUPEE_AMOUNT) {
      errors.amount = 'Amount must not exceed ₹100 Crore';
    }
  }

  if (!values.categoryId) {
    errors.categoryId = 'Please select a category';
  } else if (categories.length > 0) {
    const selectedCategory = categories.find((cat) => cat.id === values.categoryId);
    if (!selectedCategory) {
      errors.categoryId = 'Selected category does not exist';
    } else if (selectedCategory.type !== type) {
      errors.categoryId = 'Selected category does not match transaction type';
    }
  }

  if (!values.date || !DATE_ONLY_REGEX.test(values.date)) {
    errors.date = 'Please select a valid date';
  } else {
    const [year, month, day] = values.date.split('-').map(Number);
    const parsed = new Date(Date.UTC(year, month - 1, day));
    if (
      parsed.getUTCFullYear() !== year ||
      parsed.getUTCMonth() !== month - 1 ||
      parsed.getUTCDate() !== day
    ) {
      errors.date = 'Please select a valid calendar date';
    }
  }

  if (
    values.paymentMethod &&
    values.paymentMethod !== 'Cash' &&
    values.paymentMethod !== 'Digital / UPI'
  ) {
    errors.paymentMethod = 'Payment method must be Cash or Digital / UPI';
  }

  if (trimmedNote.length > 500) {
    errors.note = 'Note must not exceed 500 characters';
  }

  return errors;
}
