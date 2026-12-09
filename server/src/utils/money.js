export const MIN_AMOUNT_PAISE = 1;
export const MAX_AMOUNT_PAISE = 100000000000; // ₹100 Crore

const RUPEE_DECIMAL_STRING_REGEX = /^\d+(?:\.\d{1,2})?$/;

/**
 * Validates that an integer paise value is within JavaScript's safe-integer bounds.
 * @param {number} paise
 * @returns {number}
 */
export function assertSafePaise(paise) {
  if (typeof paise !== 'number' || !Number.isInteger(paise) || !Number.isSafeInteger(paise)) {
    throw new Error('Monetary value must be a JavaScript safe integer in paise');
  }
  return paise;
}

/**
 * Converts a positive rupee decimal string (max 2 decimal places) into exact integer paise.
 * Never uses floating-point multiplication.
 * @param {string} amountInput
 * @returns {number}
 */
export function rupeesToPaise(amountInput) {
  if (typeof amountInput !== 'string') {
    throw new Error('Amount must be provided as a decimal string');
  }

  const trimmed = amountInput.trim();
  if (!RUPEE_DECIMAL_STRING_REGEX.test(trimmed)) {
    throw new Error('Amount must be a positive decimal string with at most two decimal places');
  }

  const [wholePart, fractionPart = ''] = trimmed.split('.');
  const paddedFraction = fractionPart.padEnd(2, '0');
  const totalPaiseBigInt = BigInt(wholePart) * 100n + BigInt(paddedFraction);

  if (totalPaiseBigInt < BigInt(MIN_AMOUNT_PAISE)) {
    throw new Error('Amount must be greater than 0');
  }

  if (totalPaiseBigInt > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error('Amount exceeds JavaScript safe integer limits');
  }

  const totalPaise = Number(totalPaiseBigInt);
  assertSafePaise(totalPaise);

  if (totalPaise > MAX_AMOUNT_PAISE) {
    throw new Error('Amount exceeds maximum allowed limit (₹100 Crore)');
  }

  return totalPaise;
}

/**
 * Converts integer paise to an exact fixed-2-decimal rupee string for display when needed.
 * Uses integer arithmetic to avoid floating-point drift.
 * @param {number} paise
 * @returns {string}
 */
export function paiseToRupeeString(paise) {
  assertSafePaise(paise);

  const isNegative = paise < 0;
  const absPaise = BigInt(Math.abs(paise));
  const whole = absPaise / 100n;
  const remainder = absPaise % 100n;

  return `${isNegative ? '-' : ''}${whole.toString()}.${remainder.toString().padStart(2, '0')}`;
}
