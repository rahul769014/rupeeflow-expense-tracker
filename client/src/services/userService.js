import { apiRequest } from './apiClient.js';

export async function updateProfileApi(payload) {
  const res = await apiRequest('/users/profile', {
    method: 'PATCH',
    body: payload,
  });
  return res.data.user;
}

export async function changePasswordApi(payload) {
  const res = await apiRequest('/users/password', {
    method: 'PATCH',
    body: payload,
  });
  return res;
}
