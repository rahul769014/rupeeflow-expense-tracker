import { apiRequest } from './apiClient.js';

export async function fetchBudgets(year, month) {
  const response = await apiRequest(`/budgets?year=${encodeURIComponent(year)}&month=${encodeURIComponent(month)}`);
  return response.data;
}

export async function createBudget(payload) {
  const response = await apiRequest('/budgets', { method: 'POST', body: payload });
  return response.data;
}

export async function updateBudget(id, payload) {
  const response = await apiRequest(`/budgets/${encodeURIComponent(id)}`, { method: 'PATCH', body: payload });
  return response.data;
}

export async function deleteBudget(id) {
  const response = await apiRequest(`/budgets/${encodeURIComponent(id)}`, { method: 'DELETE' });
  return response.data;
}
