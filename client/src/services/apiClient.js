const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '/api').trim().replace(/\/+$/, '');
const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const SLOW_SERVER_THRESHOLD_MS = 3000;

let cachedCsrfToken = null;
let unauthorizedHandler = null;
let slowServerHandler = null;
let activeRequestCount = 0;
let slowRequestTimer = null;
let isSlowServerNotified = false;

export class ApiError extends Error {
  constructor(message, status, errors = [], transient = false) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.errors = errors;
    this.transient = transient;
  }
}

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

export function setSlowServerHandler(handler) {
  slowServerHandler = handler;
}

export function clearCachedCsrfToken() {
  cachedCsrfToken = null;
}

function beginTrackedRequest() {
  activeRequestCount += 1;
  if (activeRequestCount === 1 && !slowRequestTimer && typeof window !== 'undefined') {
    slowRequestTimer = window.setTimeout(() => {
      slowRequestTimer = null;
      if (activeRequestCount > 0 && !isSlowServerNotified) {
        isSlowServerNotified = true;
        if (typeof slowServerHandler === 'function') {
          slowServerHandler(true);
        }
      }
    }, SLOW_SERVER_THRESHOLD_MS);
  }
}

function endTrackedRequest() {
  activeRequestCount = Math.max(0, activeRequestCount - 1);
  if (activeRequestCount === 0) {
    if (slowRequestTimer && typeof window !== 'undefined') {
      window.clearTimeout(slowRequestTimer);
      slowRequestTimer = null;
    }
    if (isSlowServerNotified) {
      isSlowServerNotified = false;
      if (typeof slowServerHandler === 'function') {
        slowServerHandler(false);
      }
    }
  }
}

async function trackedFetch(url, options) {
  beginTrackedRequest();
  try {
    return await fetch(url, options);
  } finally {
    endTrackedRequest();
  }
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

  let response;
  try {
    response = await trackedFetch(`${API_BASE_URL}/auth/csrf-token`, {
      method: 'GET',
      credentials: 'include',
    });
  } catch {
    throw new ApiError('Unable to reach server. Please check your connection.', 0, [], true);
  }

  if (!response.ok) {
    throw new ApiError('Failed to initialize security token', response.status, [], response.status >= 500);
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
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const headers = {
    ...(options.body !== undefined && !isFormData ? { 'Content-Type': 'application/json' } : {}),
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
    response = await trackedFetch(`${API_BASE_URL}${normalizedPath}`, {
      method,
      credentials: 'include',
      headers,
      body: options.body === undefined ? undefined : isFormData ? options.body : JSON.stringify(options.body),
    });
  } catch {
    throw new ApiError('Unable to reach server. Please check your connection.', 0, [], true);
  }

  if (response.ok && options.responseType === 'blob') return response.blob();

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

    const transient = response.status >= 500 && (!payload || [502, 503, 504].includes(response.status));
    const message = payload?.message || (response.status >= 500
      ? 'Server temporarily unavailable. Please try again.' : 'Request failed. Please try again.');
    const errors = Array.isArray(payload?.errors) ? payload.errors : [];
    throw new ApiError(message, response.status, errors, transient);
  }

  return payload;
}
