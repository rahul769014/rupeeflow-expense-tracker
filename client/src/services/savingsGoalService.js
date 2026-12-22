import { apiRequest } from './apiClient.js';

export async function fetchSavingsGoals({ before, limit = 20 } = {}) {
  const query = new URLSearchParams({ limit: String(limit) });
  if (before) query.set('before', before);
  const response = await apiRequest(`/savings-goals?${query.toString()}`);
  return response.data;
}

export async function createSavingsGoal(payload) {
  const response = await apiRequest('/savings-goals', { method: 'POST', body: payload });
  return response.data.goal;
}

export async function updateSavingsGoal(id, payload) {
  const response = await apiRequest(`/savings-goals/${encodeURIComponent(id)}`, { method: 'PATCH', body: payload });
  return response.data.goal;
}

export async function deleteSavingsGoal(id, revision) {
  const response = await apiRequest(`/savings-goals/${encodeURIComponent(id)}`, {
    method: 'DELETE', body: { revision },
  });
  return response.data;
}

export async function fetchSavingsContributions(goalId, { before, limit = 50 } = {}) {
  const query = new URLSearchParams({ limit: String(limit) });
  if (before) query.set('before', before);
  const response = await apiRequest(`/savings-goals/${encodeURIComponent(goalId)}/contributions?${query.toString()}`);
  return response.data;
}

export async function createSavingsContribution(goalId, payload, idempotencyKey) {
  const response = await apiRequest(`/savings-goals/${encodeURIComponent(goalId)}/contributions`, {
    method: 'POST', body: payload, headers: { 'Idempotency-Key': idempotencyKey },
  });
  return response.data;
}

export async function updateSavingsContribution(goalId, contributionId, payload) {
  const response = await apiRequest(
    `/savings-goals/${encodeURIComponent(goalId)}/contributions/${encodeURIComponent(contributionId)}`,
    { method: 'PATCH', body: payload },
  );
  return response.data;
}

export async function deleteSavingsContribution(goalId, contributionId, revision) {
  const response = await apiRequest(
    `/savings-goals/${encodeURIComponent(goalId)}/contributions/${encodeURIComponent(contributionId)}`,
    { method: 'DELETE', body: { revision } },
  );
  return response.data;
}
