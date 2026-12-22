import { describe, expect, it } from 'vitest';
import { afterEach, vi } from 'vitest';
import { createSpendingReportPdf } from '../utils/spendingReportPdf.js';

afterEach(() => { vi.useRealTimers(); });

const base = {
  generatedAtUtc: '2026-12-19T00:00:00.000Z',
  timezone: 'UTC',
  report: {
    period: { period: 'month', year: 2026, month: 12, start: '2026-12-01T00:00:00.000Z',
      end: '2027-01-01T00:00:00.000Z', cutoff: '2026-12-21T00:00:00.000Z',
      previousStart: '2026-11-01T00:00:00.000Z', previousEnd: '2026-11-20T00:00:00.000Z', incomplete: true },
    current: { incomePaise: 100000, expensesPaise: 40000, moneyLeftPaise: 60000, count: 2, savingsRate: 60 },
    previous: { incomePaise: 80000, expensesPaise: 30000, moneyLeftPaise: 50000, count: 2, savingsRate: 62.5 },
    changes: { income: { differencePaise: 20000 }, expenses: { differencePaise: 10000 }, moneyLeft: { differencePaise: 10000 } },
    categories: [{ name: 'Food & Dining', totalPaise: 40000, count: 1, share: 100 }],
    trend: [
      { bucket: 1, incomePaise: 100000, expensesPaise: 0, moneyLeftPaise: 100000 },
      { bucket: 19, incomePaise: 0, expensesPaise: 40000, moneyLeftPaise: -40000 },
    ],
  },
  comparison: {
    periods: { current: { startUtc: '2026-12-01T00:00:00.000Z', endExclusiveUtc: '2027-01-01T00:00:00.000Z', effectiveCutoffUtc: '2026-12-21T00:00:00.000Z', incomplete: true },
      comparison: { startUtc: '2026-10-01T00:00:00.000Z', endExclusiveUtc: '2026-11-01T00:00:00.000Z', effectiveCutoffUtc: '2026-10-20T00:00:00.000Z', incomplete: true } },
    current: { incomePaise: 100000, expensesPaise: 40000, moneyLeftPaise: 60000, count: 2, savingsRate: 60 },
    comparison: { incomePaise: 80000, expensesPaise: 30000, moneyLeftPaise: 50000, count: 2, savingsRate: 62.5 },
    changes: { income: { differencePaise: 20000, percentChange: 25 }, expenses: { differencePaise: 10000, percentChange: 33.33 },
      moneyLeft: { differencePaise: 10000 }, savingsRate: { differencePercentagePoints: -2.5 } },
    categories: [{ name: 'Food & Dining', currentExpensesPaise: 40000, comparisonExpensesPaise: 30000,
      differencePaise: 10000, percentChange: 33.33 }],
    insights: [{ code: 'EXPENSES_INCREASED', differencePaise: 10000 }],
  },
};

const pageCount = pdf => (pdf.match(/\/Type\s*\/Page\b/g) || []).length;

describe('spending report PDF generator', () => {
  it('creates a compact one-page INR report with a partial-period label', () => {
    const { doc, filename } = createSpendingReportPdf({ ...base, comparison: undefined, report: { ...base.report, trend: [] } });
    const output = doc.output();
    expect(filename).toBe('RupeeFlow_Report_2026-12.pdf');
    expect(pageCount(output)).toBe(1);
    expect(output).toContain('INR 1,000.00');
    expect(output).toContain('INR 400.00');
    expect(output).toContain('Food & Dining');
    expect(output).toContain('In progress');
    expect(output).not.toContain('account@example');
  });

  it('includes distinct comparison ranges, omits historical in-progress labels, and capitalizes insights', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-19T12:00:00.000Z'));
    const output = createSpendingReportPdf(base).doc.output();
    expect(output).toContain('Advanced spending comparison');
    expect(output).toContain('Current period: 1 Dec 2026 - 20 Dec 2026 UTC | In progress');
    expect(output).toContain('Comparison period: 1 Oct 2026 - 19 Oct 2026 UTC');
    expect(output).not.toContain('Comparison period: 1 Oct 2026 - 19 Oct 2026 UTC | In progress');
    expect(output).toContain('Recorded expenses increased');
    expect(output).toContain('percentage points');
    expect(output).toContain('Recorded insights');
  });

  it('omits the advanced section when it repeats the report and previous-period comparison', () => {
    const current = { startUtc: base.report.period.start, endExclusiveUtc: base.report.period.end,
      effectiveCutoffUtc: base.report.period.cutoff, incomplete: true };
    const previous = { startUtc: base.report.period.previousStart, endExclusiveUtc: base.report.period.start,
      effectiveCutoffUtc: base.report.period.previousEnd, incomplete: true };
    const sameComparison = { ...base.comparison, periods: { current, comparison: previous } };
    const output = createSpendingReportPdf({ ...base, comparison: sameComparison }).doc.output();
    expect(output).not.toContain('Advanced spending comparison');
  });

  it('omits zero category and trend bars while keeping accurate shares', () => {
    const data = { ...base, comparison: undefined, report: { ...base.report,
      categories: [{ name: 'Zero', totalPaise: 0, count: 0, share: 0 }, { name: 'Half', totalPaise: 20000, count: 1, share: 50 }],
      trend: [{ bucket: 1, incomePaise: 0, expensesPaise: 0, moneyLeftPaise: 0 }],
    } };
    const { doc } = createSpendingReportPdf(data);
    const output = doc.output();
    expect(output).toContain('Half');
    expect(output).toContain('50%');
    expect(output).toContain('No trend amounts were recorded');
  });

  it('formats yearly reports, negative Money Left and a zero-income savings rate', () => {
    const yearly = { ...base, comparison: undefined, report: { ...base.report,
      period: { period: 'year', year: 2025, start: '2025-01-01T00:00:00.000Z', end: '2026-01-01T00:00:00.000Z', cutoff: '2026-01-01T00:00:00.000Z', incomplete: false },
      current: { incomePaise: 0, expensesPaise: 500, moneyLeftPaise: -500, count: 1, savingsRate: null },
      previous: { incomePaise: 0, expensesPaise: 0, moneyLeftPaise: 0, count: 0, savingsRate: null },
      categories: [], trend: [],
    } };
    const { doc, filename } = createSpendingReportPdf(yearly);
    const output = doc.output();
    expect(filename).toBe('RupeeFlow_Report_2025.pdf');
    expect(output).toContain('-INR 5.00');
    expect(output).toContain('Not available');
  });

  it('paginates long category data and repeats page headers/footers', () => {
    const categories = Array.from({ length: 100 }, (_, index) => ({ name: `Category ${index + 1}`,
      totalPaise: 10000 + index, count: 1, share: 1 }));
    const { doc } = createSpendingReportPdf({ ...base, comparison: undefined,
      report: { ...base.report, categories, trend: [] } });
    const output = doc.output();
    expect(pageCount(output)).toBeGreaterThan(1);
    expect(output).toContain('Category 100');
    expect(output).toContain('Page 1 of');
    const pageStreams = doc.internal.pages.slice(1).map(operators => operators.join(''));
    const orphanedCategoryHeaders = pageStreams.filter(page => page.includes('(Category) Tj') && !/\(Category \d+\) Tj/.test(page));
    expect(orphanedCategoryHeaders).toHaveLength(0);
  });

  it('rejects malformed and over-bound data before building a file', () => {
    expect(() => createSpendingReportPdf({})).toThrow('incomplete');
    expect(() => createSpendingReportPdf({ ...base, report: { ...base.report,
      categories: Array.from({ length: 101 }, () => ({ name: 'Category', totalPaise: 1 })) } })).toThrow('supported PDF size');
  });
});
