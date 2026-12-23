import { apiRequest, clearCachedCsrfToken, ApiError } from './apiClient.js';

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
  return res.data.user;
}

export async function loginUserApi(payload) {
  const attempt = () => apiRequest('/auth/login', {
    method: 'POST', body: payload, skipAuthRedirect: true,
  });
  let res;
  try {
    res = await attempt();
  } catch (error) {
    if (!(error instanceof ApiError) || !error.transient) throw error;
    // A proxy restart can interrupt login. Retry once, without retrying invalid credentials.
    await new Promise(resolve => setTimeout(resolve, 400));
    res = await attempt();
  }
  // The authentication response already supplies the rotated CSRF token and cookie.
  return res.data.user;
}

export async function logoutUserApi() {
  await apiRequest('/auth/logout', {
    method: 'POST',
    skipAuthRedirect: true,
  });
  clearCachedCsrfToken();
}
