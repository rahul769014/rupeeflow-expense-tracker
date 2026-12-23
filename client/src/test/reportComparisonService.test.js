import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../services/apiClient.js', () => ({ apiRequest: vi.fn(async () => ({ data: { result: 'ok' } })) }));

import { apiRequest } from '../services/apiClient.js';
import { fetchSpendingComparison, fetchSpendingPdfData } from '../services/reportService.js';

describe('spending comparison API client', () => {
  beforeEach(() => vi.clearAllMocks());

  it('sends strict month and year query parameters', async () => {
    await fetchSpendingComparison({ period: 'month', year: 2026, month: 12 });
    expect(apiRequest).toHaveBeenLastCalledWith('/reports/spending/compare?period=month&year=2026&month=12');
    await fetchSpendingComparison({ period: 'year', year: 2026 });
    expect(apiRequest).toHaveBeenLastCalledWith('/reports/spending/compare?period=year&year=2026');
  });

  it('serializes all four custom UTC date-only boundaries', async () => {
    await fetchSpendingComparison({ period: 'custom', startDate: '2026-10-01', endDate: '2026-10-31', compareStartDate: '2026-08-31', compareEndDate: '2026-09-30' });
    expect(apiRequest).toHaveBeenCalledWith('/reports/spending/compare?period=custom&startDate=2026-10-01&endDate=2026-10-31&compareStartDate=2026-08-31&compareEndDate=2026-09-30');
  });

  it('fetches PDF data and reuses the selected month/year comparison endpoint', async () => {
    await fetchSpendingPdfData({ period: 'year', year: 2026 }, { period: 'month', year: 2025, month: 11 });
    expect(apiRequest).toHaveBeenNthCalledWith(1, '/reports/spending/pdf-data?period=year&year=2026');
    expect(apiRequest).toHaveBeenNthCalledWith(2, '/reports/spending/compare?period=month&year=2025&month=11');
  });

  it('bundles a custom comparison into the Pro PDF data endpoint', async () => {
    await fetchSpendingPdfData({ period: 'month', year: 2026, month: 12 }, {
      period: 'custom', startDate: '2026-12-01', endDate: '2026-12-10',
      compareStartDate: '2026-11-21', compareEndDate: '2026-11-30',
    });
    expect(apiRequest).toHaveBeenCalledOnce();
    expect(apiRequest).toHaveBeenCalledWith('/reports/spending/pdf-data?period=month&year=2026&month=12&comparison=custom&startDate=2026-12-01&endDate=2026-12-10&compareStartDate=2026-11-21&compareEndDate=2026-11-30');
  });
});
