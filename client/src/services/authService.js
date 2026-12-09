import { apiRequest, clearCachedCsrfToken, ensureCsrfToken } from './apiClient.js';

export async function fetchCurrentUserApi() {
  const res = await apiRequest('/auth/me', {
    method: 'GET',
    skipAuthRedirect: true,
  });
  return res.data.user;
}

export async function registerUserApi(payload) {
  const res = await apiRequest('/auth/register', {
    method: 'POST',
    body: payload,
    skipAuthRedirect: true,
  });
  await ensureCsrfToken(true);
  return res.data.user;
}

export async function loginUserApi(payload) {
  const res = await apiRequest('/auth/login', {
    method: 'POST',
    body: payload,
    skipAuthRedirect: true,
  });
  await ensureCsrfToken(true);
  return res.data.user;
}

export async function logoutUserApi() {
  await apiRequest('/auth/logout', {
    method: 'POST',
    skipAuthRedirect: true,
  });
  clearCachedCsrfToken();
}
