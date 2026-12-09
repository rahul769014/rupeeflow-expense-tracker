const CATEGORY_STYLE_MAP = {
  // 6 DESIGN.md primary pill token pairs
  'food-and-dining': {
    badgeClass: 'bg-cat-food-bg text-cat-food-text',
    icon: 'restaurant',
    chartColor: '#C2410C',
  },
  'housing-rent': {
    badgeClass: 'bg-cat-rent-bg text-cat-rent-text',
    icon: 'home',
    chartColor: '#0F766E',
  },
  transportation: {
    badgeClass: 'bg-cat-travel-bg text-cat-travel-text',
    icon: 'flight_takeoff',
    chartColor: '#15803D',
  },
  shopping: {
    badgeClass: 'bg-cat-shopping-bg text-cat-shopping-text',
    icon: 'shopping_bag',
    chartColor: '#7E22CE',
  },
  utilities: {
    badgeClass: 'bg-cat-bills-bg text-cat-bills-text',
    icon: 'receipt',
    chartColor: '#B91C1C',
  },
  salary: {
    badgeClass: 'bg-cat-salary-bg text-cat-salary-text',
    icon: 'payments',
    chartColor: '#047857',
  },

  // Remaining 8 PRD.md categories mapped strictly to DESIGN.md tokens
  freelance: {
    badgeClass: 'bg-primary-container text-on-primary-container',
    icon: 'laptop_mac',
    chartColor: '#115E59',
  },
  investment: {
    badgeClass: 'bg-income-container text-on-income-container',
    icon: 'trending_up',
    chartColor: '#10B981',
  },
  gift: {
    badgeClass: 'bg-cat-shopping-bg text-cat-shopping-text',
    icon: 'redeem',
    chartColor: '#7E22CE',
  },
  healthcare: {
    badgeClass: 'bg-expense-container text-on-expense-container',
    icon: 'medical_services',
    chartColor: '#EF4444',
  },
  education: {
    badgeClass: 'bg-primary-container text-on-primary-container',
    icon: 'school',
    chartColor: '#0F766E',
  },
  entertainment: {
    badgeClass: 'bg-cat-food-bg text-cat-food-text',
    icon: 'movie',
    chartColor: '#C2410C',
  },
};

const FALLBACK_BY_TYPE = {
  income: {
    badgeClass: 'bg-income-container text-on-income-container',
    icon: 'account_balance_wallet',
    chartColor: '#047857',
  },
  expense: {
    badgeClass: 'bg-surface-subtle text-on-surface-variant',
    icon: 'category',
    chartColor: '#57534E',
  },
};

/**
 * Resolves badge colors, icon, and chart stroke/fill color for a category.
 * @param {{ slug?: string, type?: 'income' | 'expense' } | null | undefined} category
 */
export function getCategoryStyle(category) {
  const slug = category?.slug || '';
  if (CATEGORY_STYLE_MAP[slug]) {
    return CATEGORY_STYLE_MAP[slug];
  }
  return FALLBACK_BY_TYPE[category?.type] || FALLBACK_BY_TYPE.expense;
}
