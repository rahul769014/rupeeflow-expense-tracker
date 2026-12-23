import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAppStore } from '../store/store.js';
import { SpendingReportsPage } from '../pages/SpendingReportsPage.jsx';
import { fetchSpendingReport, fetchSpendingComparison, downloadSpendingReport, fetchSpendingPdfData } from '../services/reportService.js';
import { createSpendingReportPdf } from '../utils/spendingReportPdf.js';
const pdfSave = vi.fn();

vi.mock('../services/reportService.js', () => ({
  fetchSpendingReport: vi.fn(), downloadSpendingReport: vi.fn(),
  fetchSpendingComparison: vi.fn(), fetchSpendingPdfData: vi.fn(),
}));
vi.mock('../utils/spendingReportPdf.js', () => ({
  createSpendingReportPdf: vi.fn(() => ({ doc: { save: pdfSave }, filename: 'RupeeFlow_Report_2024-03.pdf' })),
}));
const data = {
  period: { cutoff: '2024-03-16T00:00:00Z', previousStart: '2024-02-01T00:00:00Z', previousEnd: '2024-02-16T00:00:00Z', incomplete: true },
  current: { incomePaise: 10000, expensesPaise: 12000, moneyLeftPaise: -2000, count: 2, savingsRate: -20 },
  previous: { incomePaise: 0, moneyLeftPaise: 0 },
  comparison: { expenses: { differencePaise: 12000, percent: null }, income: { differencePaise: 10000 }, moneyLeft: { differencePaise: -2000 } },
  breakdown: [{ categoryId: 'a', name: 'Food', totalPaise: 12000, share: 100 }],
  trend: [{ bucket: 1, incomePaise: 10000, expensesPaise: 12000 }],
};
const comparison = {
  periods: { mode: 'month', timezone: 'UTC',
    current: { startUtc: '2026-12-01T00:00:00.000Z', endExclusiveUtc: '2027-01-01T00:00:00.000Z', effectiveCutoffUtc: '2026-12-21T00:00:00.000Z', incomplete: true },
    comparison: { startUtc: '2026-11-01T00:00:00.000Z', endExclusiveUtc: '2026-12-01T00:00:00.000Z', effectiveCutoffUtc: '2026-11-20T00:00:00.000Z', incomplete: true } },
  current: { incomePaise: 200000, expensesPaise: 100000, moneyLeftPaise: 100000, count: 3, savingsRate: 50 },
  comparison: { incomePaise: 150000, expensesPaise: 80000, moneyLeftPaise: 70000, count: 2, savingsRate: 46.67 },
  changes: { income: { differencePaise: 50000, percentChange: 33.33 }, expenses: { differencePaise: 20000, percentChange: 25 }, moneyLeft: { differencePaise: 30000 }, savingsRate: { differencePercentagePoints: 3.33 } },
  categories: [{ categoryId: 'food', name: 'Food', currentExpensesPaise: 70000, comparisonExpensesPaise: 50000, differencePaise: 20000, percentChange: 40 }],
  insights: [{ code: 'EXPENSES_INCREASED', differencePaise: 20000 }, { code: 'CATEGORY_SPENDING_INCREASED', categoryName: 'Food', differencePaise: 20000 }, { code: 'SAVINGS_RATE_INCREASED', differencePercentagePoints: 3.33 }],
};
function renderPage(user = { isPro: true, isProExpired: false }) {
  return render(<MemoryRouter><Provider store={createAppStore({ auth: { user } })}><SpendingReportsPage /></Provider></MemoryRouter>);
}
beforeEach(() => { vi.clearAllMocks(); fetchSpendingReport.mockResolvedValue(data); fetchSpendingComparison.mockResolvedValue(comparison); fetchSpendingPdfData.mockResolvedValue({ report: data, comparison }); });
afterEach(() => { vi.useRealTimers(); });
describe('spending reports', () => {
  it('explains the current UTC cutoff and how it differs from Home month totals', async () => {
    renderPage();
    expect(screen.getByText(/Current-period totals stop at the UTC cutoff/)).toBeInTheDocument();
    await screen.findAllByText('Food');
  });

  it('masks values, charts and rates across the page', async () => {
    renderPage();
    await screen.findAllByText('Food');
    expect(screen.getByText('-20%')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Hide amounts' }));
    expect(screen.queryByText('Food')).not.toBeInTheDocument();
    expect(screen.queryByText('-20%')).not.toBeInTheDocument();
    expect(screen.getAllByText('Chart hidden')).toHaveLength(3);
    fireEvent.click(screen.getByRole('button', { name: 'Show amounts' }));
    expect(screen.getAllByText('Food').length).toBeGreaterThan(0);
  });
  it('switches periods and requires export confirmation', async () => {
    renderPage();
    await screen.findAllByText('Food');
    fireEvent.change(screen.getByLabelText('Report period'), { target: { value: 'year' } });
    await waitFor(() => expect(fetchSpendingReport).toHaveBeenLastCalledWith(expect.objectContaining({ period: 'year' })));
    await screen.findAllByText('Food');
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
    expect(downloadSpendingReport).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm download' }));
    await waitFor(() => expect(downloadSpendingReport).toHaveBeenCalledOnce());
  });

  it('requires explicit privacy consent and downloads a PDF with the selected comparison', async () => {
    renderPage();
    await screen.findAllByText('Food');
    fireEvent.click(screen.getByRole('button', { name: 'Download PDF' }));
    expect(screen.getByRole('dialog', { name: 'Download PDF report?' })).toBeInTheDocument();
    expect(screen.getByText(/unmasked financial totals/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Download report' })).toBeDisabled();
    expect(fetchSpendingPdfData).not.toHaveBeenCalled();
    fireEvent.click(screen.getByLabelText(/I understand this PDF includes actual financial amounts/i));
    fireEvent.click(screen.getByRole('button', { name: 'Download report' }));
    await waitFor(() => expect(fetchSpendingPdfData).toHaveBeenCalledOnce());
    expect(fetchSpendingPdfData.mock.calls[0][0]).toMatchObject({ period: 'month' });
    expect(fetchSpendingPdfData.mock.calls[0][1]).toMatchObject({ period: 'month' });
    expect(createSpendingReportPdf).toHaveBeenCalledWith({ report: data, comparison });
    expect(pdfSave).toHaveBeenCalledWith('RupeeFlow_Report_2024-03.pdf');
    expect(await screen.findByText(/PDF download started/)).toBeInTheDocument();
  });

  it('allows omitting the comparison and surfaces PDF errors', async () => {
    fetchSpendingPdfData.mockRejectedValueOnce(new Error('PDF data unavailable'));
    renderPage();
    await screen.findAllByText('Food');
    fireEvent.click(screen.getByRole('button', { name: 'Download PDF' }));
    fireEvent.click(screen.getByLabelText('Include the selected advanced comparison'));
    fireEvent.click(screen.getByLabelText(/I understand this PDF includes actual financial amounts/i));
    fireEvent.click(screen.getByRole('button', { name: 'Download report' }));
    expect(await screen.findByText('PDF data unavailable')).toBeInTheDocument();
    expect(fetchSpendingPdfData).toHaveBeenCalledWith(expect.objectContaining({ period: 'month' }), null);
  });

  it('offers PDF export to Free users as a Pro upgrade link', async () => {
    renderPage({ isPro: false, isProExpired: false });
    await screen.findAllByText('Food');
    expect(screen.getByRole('link', { name: 'PDF export · Pro' })).toHaveAttribute('href', '/upgrade');
    expect(screen.queryByRole('button', { name: 'Download PDF' })).not.toBeInTheDocument();
  });

  it('ignores stale responses and retries errors', async () => {
    let finish;
    fetchSpendingReport.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
      .mockRejectedValueOnce(new Error('Unavailable')).mockResolvedValue(data);
    renderPage();
    fireEvent.change(screen.getByLabelText('Report period'), { target: { value: 'year' } });
    await screen.findByText('Unavailable');
    finish({ ...data, breakdown: [{ categoryId: 'stale', name: 'Stale result', totalPaise: 1, share: 100 }] });
    expect(screen.queryByText('Stale result')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await screen.findAllByText('Food');
  });

  it('loads Pro comparisons with period labels, accessible charts, categories, and factual insights', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-19T12:00:00.000Z'));
    renderPage();
    await screen.findByRole('heading', { name: 'Advanced spending comparisons' });
    expect(await screen.findByText('Income and expense comparison')).toBeInTheDocument();
    expect(screen.getByRole('table', { name: /income and expense values/i })).toBeInTheDocument();
    expect(screen.getByRole('table', { name: /current and comparison expense totals/i })).toBeInTheDocument();
    expect(screen.getByText('1 Nov 2026 – 19 Nov 2026 UTC')).toBeInTheDocument();
    expect(screen.getAllByText('In progress')).toHaveLength(1);
    expect(screen.getByText('Savings rate increased by 3.33 percentage points.')).toBeInTheDocument();
    expect(fetchSpendingComparison).toHaveBeenCalledWith(expect.objectContaining({ period: 'month' }));
  });

  it('sends a strict yearly query without an irrelevant month parameter', async () => {
    renderPage();
    await screen.findByText('Income and expense comparison');
    fireEvent.change(screen.getByLabelText('Compare by'), { target: { value: 'year' } });
    await waitFor(() => expect(fetchSpendingComparison).toHaveBeenLastCalledWith(expect.objectContaining({ period: 'year' })));
    expect(fetchSpendingComparison.mock.lastCall[0]).not.toHaveProperty('month');
  });

  it('validates equal custom periods and does not request an invalid comparison', async () => {
    renderPage();
    await screen.findByText('Income and expense comparison');
    fireEvent.change(screen.getByLabelText('Compare by'), { target: { value: 'custom' } });
    await waitFor(() => expect(fetchSpendingComparison).toHaveBeenLastCalledWith(expect.objectContaining({ period: 'custom' })));
    const start = screen.getAllByLabelText('Start date')[0].value;
    const callCount = fetchSpendingComparison.mock.calls.length;
    fireEvent.change(screen.getAllByLabelText('End date')[0], { target: { value: start } });
    expect(await screen.findByRole('alert')).toHaveTextContent('same number of days');
    expect(fetchSpendingComparison).toHaveBeenCalledTimes(callCount);
  });

  it('masks all comparison details while preserving only the period labels', async () => {
    renderPage();
    await screen.findByText('Income and expense comparison');
    fireEvent.click(screen.getByRole('button', { name: 'Hide amounts' }));
    expect(screen.queryByText('Food')).not.toBeInTheDocument();
    expect(screen.queryByText(/expenses increased/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('table', { name: /income and expense values/i })).not.toBeInTheDocument();
    expect(screen.getAllByText('Chart hidden')).toHaveLength(3);
    expect(screen.getByText(/Current period:/)).toBeInTheDocument();
  });

  it('keeps comparison data unavailable to Free and expired Pro users', async () => {
    const store = createAppStore({ auth: { user: { isPro: false, isProExpired: false } } });
    render(<MemoryRouter><Provider store={store}><SpendingReportsPage /></Provider></MemoryRouter>);
    expect(await screen.findByRole('link', { name: 'See Pro membership' })).toHaveAttribute('href', '/upgrade');
    expect(fetchSpendingComparison).not.toHaveBeenCalled();
  });

  it('offers renewal to expired Pro members without requesting comparison data', async () => {
    const store = createAppStore({ auth: { user: { isPro: false, isProExpired: true } } });
    render(<MemoryRouter><Provider store={store}><SpendingReportsPage /></Provider></MemoryRouter>);
    expect(await screen.findByRole('link', { name: 'Renew Pro membership' })).toHaveAttribute('href', '/upgrade');
    expect(screen.getByText(/Your Pro membership has expired/)).toBeInTheDocument();
    expect(fetchSpendingComparison).not.toHaveBeenCalled();
  });

  it('announces loading and gives a clear empty-period state', async () => {
    fetchSpendingComparison.mockImplementationOnce(() => new Promise(() => {}));
    const { unmount } = renderPage();
    expect(await screen.findByText('Loading advanced comparison…')).toBeInTheDocument();
    unmount();
    fetchSpendingComparison.mockResolvedValueOnce({
      ...comparison,
      current: { incomePaise: 0, expensesPaise: 0, moneyLeftPaise: 0, count: 0, savingsRate: null },
      comparison: { incomePaise: 0, expensesPaise: 0, moneyLeftPaise: 0, count: 0, savingsRate: null },
      changes: { income: { differencePaise: 0, percentChange: null }, expenses: { differencePaise: 0, percentChange: null }, moneyLeft: { differencePaise: 0 }, savingsRate: { differencePercentagePoints: null } },
      categories: [], insights: [{ code: 'NO_ACTIVITY' }],
    });
    renderPage();
    expect(await screen.findByText(/No transactions were recorded in either period/)).toBeInTheDocument();
    expect(screen.queryByRole('table', { name: /income and expense values/i })).not.toBeInTheDocument();
  });

  it('shows recoverable comparison errors', async () => {
    fetchSpendingComparison.mockRejectedValueOnce(new Error('Comparison unavailable'));
    renderPage();
    expect(await screen.findByText('Comparison unavailable')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry comparison' }));
    expect(await screen.findByText('Income and expense comparison')).toBeInTheDocument();
  });
});
