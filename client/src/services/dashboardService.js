import { apiRequest } from './apiClient.js';

/**
 * Fetches dashboard KPIs, monthly summary, 6-month cash flow,
 * category expense breakdown, and recent transactions.
 * @param {{ month?: string, recentLimit?: number }} [params]
 */
export async function fetchDashboardSummaryApi(params = {}) {
  const searchParams = new URLSearchParams();
  if (params.month) {
    searchParams.set('month', params.month);
  }
  if (params.recentLimit !== undefined && params.recentLimit !== null) {
    searchParams.set('recentLimit', String(params.recentLimit));
  }
  const query = searchParams.toString();
  const response = await apiRequest(`/dashboard/summary${query ? `?${query}` : ''}`);
  return response.data;
}
