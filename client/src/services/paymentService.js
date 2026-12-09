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

export const createRazorpayOrder = createProOrderApi;
export const verifyRazorpayPayment = verifyProPaymentApi;
