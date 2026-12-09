const inrIntegerFormatter = new Intl.NumberFormat('en-IN', {
  maximumFractionDigits: 0,
});

/**
 * Converts integer paise to an exact decimal rupee string for form inputs (e.g. 124050 -> "1240.50", 64000 -> "640").
 * Uses integer arithmetic only (no floating-point division).
 * @param {number} amountPaise
 * @returns {string}
 */
export function paiseToDecimalInput(amountPaise) {
  if (!Number.isFinite(amountPaise)) return '';
  const absPaise = Math.abs(Math.trunc(amountPaise));
  const whole = Math.floor(absPaise / 100);
  const remainder = absPaise % 100;
  if (remainder === 0) return String(whole);
  return `${whole}.${String(remainder).padStart(2, '0')}`;
}

/**
 * Formats integer paise into Indian Rupee notation (e.g. "₹45,200", "+₹65,000", "-₹1,240.50").
 * Uses integer arithmetic to avoid IEEE-754 precision drift.
 * @param {number} amountPaise
 * @param {{ signed?: boolean, type?: 'income' | 'expense' }} [options]
 * @returns {string}
 */
export function formatInrFromPaise(amountPaise = 0, options = {}) {
  const safePaise = Number.isFinite(amountPaise) ? Math.trunc(amountPaise) : 0;
  const absPaise = Math.abs(safePaise);
  const whole = Math.floor(absPaise / 100);
  const remainder = absPaise % 100;

  const formattedWhole = inrIntegerFormatter.format(whole);
  const formattedNumber =
    remainder === 0 ? formattedWhole : `${formattedWhole}.${String(remainder).padStart(2, '0')}`;

  if (options.type === 'income') {
    return `+₹${formattedNumber}`;
  }
  if (options.type === 'expense') {
    return `-₹${formattedNumber}`;
  }
  if (safePaise < 0) {
    return `-₹${formattedNumber}`;
  }
  if (options.signed && safePaise > 0) {
    return `+₹${formattedNumber}`;
  }
  return `₹${formattedNumber}`;
}

/**
 * Formats compact Indian Rupee Y-axis chart tick values from integer paise (e.g. "₹80k", "₹1.5L", "₹500", "₹0").
 * @param {number} amountPaise
 * @returns {string}
 */
export function formatCompactInrFromPaise(amountPaise = 0) {
  const safeRupees = Math.round((Number.isFinite(amountPaise) ? amountPaise : 0) / 100);
  if (safeRupees === 0) return '₹0';
  if (safeRupees >= 10000000) {
    const cr = safeRupees / 10000000;
    return `₹${Number.isInteger(cr) ? cr : cr.toFixed(1)}Cr`;
  }
  if (safeRupees >= 100000) {
    const lakh = safeRupees / 100000;
    return `₹${Number.isInteger(lakh) ? lakh : lakh.toFixed(1)}L`;
  }
  if (safeRupees >= 1000) {
    const k = safeRupees / 1000;
    return `₹${Number.isInteger(k) ? k : k.toFixed(1)}k`;
  }
  return `₹${inrIntegerFormatter.format(safeRupees)}`;
}
