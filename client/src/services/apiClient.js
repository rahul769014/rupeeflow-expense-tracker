const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '/api').trim().replace(/\/+$/, '');
const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

let cachedCsrfToken = null;
let unauthorizedHandler = null;

export class ApiError extends Error {
  constructor(message, status, errors = []) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.errors = errors;
  }
}

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

export function clearCachedCsrfToken() {
  cachedCsrfToken = null;
}

function readCookie(name) {
  if (typeof document === 'undefined' || !document.cookie) return null;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = document.cookie.match(new RegExp(`(?:^|; )${escaped}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

/**
 * Ensures a valid CSRF token is available from cookie or /api/auth/csrf-token.
 * @param {boolean} [forceRefresh=false]
 * @returns {Promise<string>}
 */
export async function ensureCsrfToken(forceRefresh = false) {
  if (!forceRefresh) {
    const cookieVal = readCookie('csrfToken');
    if (cookieVal) {
      cachedCsrfToken = cookieVal;
      return cookieVal;
    }
    if (cachedCsrfToken) {
      return cachedCsrfToken;
    }
  }

  const response = await fetch(`${API_BASE_URL}/auth/csrf-token`, {
    method: 'GET',
    credentials: 'include',
  });

  if (!response.ok) {
    throw new ApiError('Failed to initialize security token', response.status);
  }

  const payload = await response.json();
  cachedCsrfToken = payload?.data?.csrfToken || readCookie('csrfToken') || '';
  return cachedCsrfToken;
}

/**
 * Executes an HTTP request against the backend API with HttpOnly cookie credentials
 * and automatic CSRF header attachment on state-changing requests.
 * @param {string} path
 * @param {{ method?: string, body?: unknown, headers?: Record<string, string>, skipAuthRedirect?: boolean }} [options]
 */
export async function apiRequest(path, options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const headers = {
    ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...(options.headers || {}),
  };

  if (MUTATING_METHODS.has(method)) {
    const csrfToken = await ensureCsrfToken();
    if (csrfToken) {
      headers['X-CSRF-Token'] = csrfToken;
    }
  }

  const normalizedPath = path.startsWith('/') ? path : `/${path}`;

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${normalizedPath}`, {
      method,
      credentials: 'include',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new ApiError('Unable to reach server. Please check your connection.', 0);
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (typeof payload?.data?.csrfToken === 'string' && payload.data.csrfToken.length > 0) {
    cachedCsrfToken = payload.data.csrfToken;
  }

  if (!response.ok) {
    if (
      response.status === 401 &&
      !options.skipAuthRedirect &&
      typeof unauthorizedHandler === 'function'
    ) {
      unauthorizedHandler();
    }

    const message = payload?.message || 'Request failed. Please try again.';
    const errors = Array.isArray(payload?.errors) ? payload.errors : [];
    throw new ApiError(message, response.status, errors);
  }

  return payload;
}
