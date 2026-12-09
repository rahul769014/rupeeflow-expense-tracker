/**
 * Exact 14 default categories defined in PRD.md Section 5F and DATABASE.md Section 2.2.
 */
export const DEFAULT_CATEGORIES = Object.freeze([
  // Income (5)
  { name: 'Salary', slug: 'salary', type: 'income', isDefault: true, userId: null },
  { name: 'Freelance', slug: 'freelance', type: 'income', isDefault: true, userId: null },
  { name: 'Investment', slug: 'investment', type: 'income', isDefault: true, userId: null },
  { name: 'Gift', slug: 'gift', type: 'income', isDefault: true, userId: null },
  { name: 'Other', slug: 'other', type: 'income', isDefault: true, userId: null },

  // Expense (9)
  { name: 'Food & Dining', slug: 'food-and-dining', type: 'expense', isDefault: true, userId: null },
  { name: 'Transportation', slug: 'transportation', type: 'expense', isDefault: true, userId: null },
  { name: 'Housing/Rent', slug: 'housing-rent', type: 'expense', isDefault: true, userId: null },
  { name: 'Utilities', slug: 'utilities', type: 'expense', isDefault: true, userId: null },
  { name: 'Shopping', slug: 'shopping', type: 'expense', isDefault: true, userId: null },
  { name: 'Healthcare', slug: 'healthcare', type: 'expense', isDefault: true, userId: null },
  { name: 'Education', slug: 'education', type: 'expense', isDefault: true, userId: null },
  { name: 'Entertainment', slug: 'entertainment', type: 'expense', isDefault: true, userId: null },
  { name: 'Other', slug: 'other', type: 'expense', isDefault: true, userId: null },
]);
