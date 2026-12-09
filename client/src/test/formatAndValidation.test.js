import { describe, expect, it } from 'vitest';
import { getCategoryStyle } from '../utils/categoryStyles.js';
import {
  formatCompactInrFromPaise,
  formatInrFromPaise,
  paiseToDecimalInput,
} from '../utils/formatCurrency.js';
import {
  formatDisplayDate,
  formatYearMonthLabel,
  toDateInputValue,
} from '../utils/formatDate.js';
import { validateTransactionForm } from '../utils/transactionValidation.js';

describe('formatCurrency, formatDate, categoryStyles & transactionValidation', () => {
  it('formats paise into Indian Rupee notation accurately without float drift', () => {
    expect(formatInrFromPaise(0)).toBe('₹0');
    expect(formatInrFromPaise(4520000)).toBe('₹45,200');
    expect(formatInrFromPaise(6500000, { type: 'income' })).toBe('+₹65,000');
    expect(formatInrFromPaise(124050, { type: 'expense' })).toBe('-₹1,240.50');
    expect(formatInrFromPaise(100000000000)).toBe('₹1,00,00,00,000');
    expect(paiseToDecimalInput(64000)).toBe('640');
    expect(paiseToDecimalInput(64005)).toBe('640.05');
    expect(formatCompactInrFromPaise(8000000)).toBe('₹80k');
    expect(formatCompactInrFromPaise(15000000)).toBe('₹1.5L');
  });

  it('formats ISO UTC dates consistently without timezone day shift', () => {
    expect(formatDisplayDate('2026-10-14T00:00:00.000Z')).toBe('14 Oct 2026');
    expect(toDateInputValue('2026-10-14T00:00:00.000Z')).toBe('2026-10-14');
    expect(formatYearMonthLabel('2026-10')).toBe('October 2026');
  });

  it('maps both primary DESIGN.md categories and remaining PRD categories cleanly', () => {
    expect(getCategoryStyle({ slug: 'food-and-dining', type: 'expense' }).badgeClass).toContain(
      'bg-cat-food-bg'
    );
    expect(getCategoryStyle({ slug: 'salary', type: 'income' }).badgeClass).toContain(
      'bg-cat-salary-bg'
    );
    expect(getCategoryStyle({ slug: 'healthcare', type: 'expense' }).badgeClass).toContain(
      'bg-expense-container'
    );
    expect(getCategoryStyle({ slug: 'other', type: 'income' }).badgeClass).toContain(
      'bg-income-container'
    );
  });

  it('validates transaction amount decimals, limits, category type match, and optional fields', () => {
    const categories = [
      { id: 'cat-food', name: 'Food & Dining', type: 'expense' },
      { id: 'cat-sal', name: 'Salary', type: 'income' },
    ];

    const missingErrors = validateTransactionForm(
      {
        type: 'expense',
        title: '',
        amount: '',
        categoryId: '',
        date: '2026-10-15',
        paymentMethod: '',
        note: '',
      },
      categories
    );
    expect(missingErrors.amount).toBe('Amount is required');
    expect(missingErrors.categoryId).toBe('Please select a category');
    expect(missingErrors.title).toBeUndefined();

    const decimalErrors = validateTransactionForm(
      {
        type: 'expense',
        title: 'Snack',
        amount: '10.123',
        categoryId: 'cat-sal',
        date: '2026-10-15',
        paymentMethod: '',
        note: '',
      },
      categories
    );
    expect(decimalErrors.amount).toContain('up to 2 decimal places');
    expect(decimalErrors.categoryId).toBe('Selected category does not match transaction type');

    const validErrors = validateTransactionForm(
      {
        type: 'expense',
        title: '',
        amount: '1240.50',
        categoryId: 'cat-food',
        date: '2026-10-15',
        paymentMethod: '',
        note: '',
      },
      categories
    );
    expect(validErrors).toEqual({});
  });
});
