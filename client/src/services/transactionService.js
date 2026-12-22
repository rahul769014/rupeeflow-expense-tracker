import { apiRequest } from './apiClient.js';

/**
 * Fetches paginated, filtered, and sorted transactions + summary totals.
 * @param {Record<string, string | number | undefined | null>} [params]
 */
export async function fetchTransactionsApi(params = {}) {
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      searchParams.set(key, String(value).trim());
    }
  });
  const query = searchParams.toString();
  const response = await apiRequest(`/transactions${query ? `?${query}` : ''}`);
  return response.data;
}

/**
 * Fetches a single transaction by ID.
 * @param {string} id
 */
export async function fetchTransactionByIdApi(id) {
  const response = await apiRequest(`/transactions/${encodeURIComponent(id)}`);
  return response.data.transaction;
}

/**
 * Creates a new income or expense transaction.
 * @param {{
 *   type: 'income' | 'expense',
 *   title?: string,
 *   amount: string,
 *   categoryId: string,
 *   date: string,
 *   paymentMethod?: '' | 'Cash' | 'Digital / UPI' | null,
 *   note?: string,
 * }} payload
 */
export async function createTransactionApi(payload) {
  const response = await apiRequest('/transactions', {
    method: 'POST',
    body: payload,
  });
  return response.data.transaction;
}

/**
 * Updates an existing transaction owned by the user.
 * @param {string} id
 * @param {Record<string, unknown>} payload
 */
export async function updateTransactionApi(id, payload) {
  const response = await apiRequest(`/transactions/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: payload,
  });
  return response.data.transaction;
}

/**
 * Deletes an existing transaction owned by the user.
 * @param {string} id
 */
export async function deleteTransactionApi(id, revision) {
  const query = revision === undefined ? '' : '?revision=' + encodeURIComponent(revision);
  const response = await apiRequest(`/transactions/${encodeURIComponent(id)}${query}`, {
    method: 'DELETE',
  });
  return response.data;
}

export async function restoreTransactionApi(id, revision) {
  const response = await apiRequest('/transactions/' + encodeURIComponent(id) + '/restore', {
    method: 'POST', body: revision === undefined ? {} : { revision },
  });
  return response.data.transaction;
}

export async function fetchDeletedTransactionsApi(page = 1) {
  const response = await apiRequest('/transactions/recently-deleted?page=' + page + '&limit=10');
  return response.data;
}

export async function fetchCorrectionHistoryApi(id) {
  const response = await apiRequest('/transactions/' + encodeURIComponent(id) + '/history');
  return response.data.history;
}

/**
 * Permanently clears all transactions owned by the authenticated user.
 */
export async function clearAllTransactionsApi() {
  const response = await apiRequest('/transactions', {
    method: 'DELETE',
  });
  return response.data;
}
