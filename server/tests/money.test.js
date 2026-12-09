import { describe, expect, it } from 'vitest';
import {
  MAX_AMOUNT_PAISE,
  assertSafePaise,
  paiseToRupeeString,
  rupeesToPaise,
} from '../src/utils/money.js';

describe('money utility (exact decimal-string conversion)', () => {
  it('converts valid rupee decimal strings into exact integer paise', () => {
    expect(rupeesToPaise('0.01')).toBe(1);
    expect(rupeesToPaise('640')).toBe(64000);
    expect(rupeesToPaise('1240.5')).toBe(124050);
    expect(rupeesToPaise('19.99')).toBe(1999);
    expect(rupeesToPaise(' 45200.05 ')).toBe(4520005);
    expect(rupeesToPaise('1000000000.00')).toBe(MAX_AMOUNT_PAISE);
  });

  it('rejects non-strings, zero, negative, >2 decimals, and unsafe numbers', () => {
    expect(() => rupeesToPaise(640)).toThrow();
    expect(() => rupeesToPaise('')).toThrow();
    expect(() => rupeesToPaise('0')).toThrow();
    expect(() => rupeesToPaise('0.00')).toThrow();
    expect(() => rupeesToPaise('-10.50')).toThrow();
    expect(() => rupeesToPaise('12.345')).toThrow();
    expect(() => rupeesToPaise('1e5')).toThrow();
    expect(() => rupeesToPaise('1,000')).toThrow();
    expect(() => rupeesToPaise('1000000000.01')).toThrow();
    expect(() => rupeesToPaise('99999999999999999999')).toThrow();
  });

  it('validates JavaScript safe integer paise and formats display strings', () => {
    expect(assertSafePaise(64000)).toBe(64000);
    expect(() => assertSafePaise(64.5)).toThrow();
    expect(() => assertSafePaise(Number.MAX_SAFE_INTEGER + 1)).toThrow();
    expect(paiseToRupeeString(64000)).toBe('640.00');
    expect(paiseToRupeeString(5)).toBe('0.05');
    expect(paiseToRupeeString(-124050)).toBe('-1240.50');
  });
});
