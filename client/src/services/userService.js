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

export async function uploadProfilePhotoApi(blob) {
  const body = new FormData();
  body.append('photo', blob, 'avatar.webp');
  const res = await apiRequest('/users/profile-photo', { method: 'POST', body });
  return res.data.user;
}

export async function removeProfilePhotoApi() {
  const res = await apiRequest('/users/profile-photo', { method: 'DELETE' });
  return res.data.user;
}

export function profilePhotoUrl(revision) {
  const base = (import.meta.env.VITE_API_BASE_URL || '/api').trim().replace(/\/+$/, '');
  return base + '/users/profile-photo?v=' + encodeURIComponent(revision || '');
}
