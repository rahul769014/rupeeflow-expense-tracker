import { apiRequest } from './apiClient.js';

export async function createProOrderApi() {
  const res = await apiRequest('/payments/create-order', {
    method: 'POST',
  });
  return res.data;
}

export async function verifyProPaymentApi(payload) {
  const res = await apiRequest('/payments/verify', {
    method: 'POST',
    body: payload,
  });
  return res.data;
}

export async function fetchPaymentHistory() {
  const res = await apiRequest('/payments/history');
  return res.data.payments || [];
}

export async function fetchPaymentHistorySummary() {
  const res = await apiRequest('/payments/history');
  return {
    payments: res.data.payments || [],
    nextBillingDate: res.data.nextBillingDate || null,
    daysRemaining: res.data.daysRemaining ?? 0,
  };
}

export const createRazorpayOrder = createProOrderApi;
export const verifyRazorpayPayment = verifyProPaymentApi;
