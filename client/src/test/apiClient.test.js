import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ApiError,
  apiRequest,
  clearCachedCsrfToken,
  ensureCsrfToken,
  setSlowServerHandler,
  setUnauthorizedHandler,
} from '../services/apiClient.js';

function createJsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('apiClient', () => {
  beforeEach(() => {
    clearCachedCsrfToken();
    setUnauthorizedHandler(null);
    setSlowServerHandler(null);
    document.cookie = 'csrfToken=; Max-Age=0; path=/';
    vi.restoreAllMocks();
  });

  afterEach(() => {
    setUnauthorizedHandler(null);
    setSlowServerHandler(null);
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('sends credentials: include on GET requests', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(createJsonResponse({ success: true, data: { user: { name: 'Arjun' } } }));

    const result = await apiRequest('/auth/me');

    expect(result.data.user.name).toBe('Arjun');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/auth/me',
      expect.objectContaining({
        method: 'GET',
        credentials: 'include',
      })
    );
  });

  it('fetches CSRF token and attaches X-CSRF-Token header on POST requests', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(createJsonResponse({ success: true, data: { csrfToken: 'csrf-123' } }))
      .mockResolvedValueOnce(createJsonResponse({ success: true, data: { user: { id: 'u1' } } }));

    await apiRequest('/auth/login', {
      method: 'POST',
      body: { email: 'arjun@example.com', password: 'Password1' },
      skipAuthRedirect: true,
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/api/auth/csrf-token',
      expect.objectContaining({
        method: 'GET',
        credentials: 'include',
      })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/auth/login',
      expect.objectContaining({
        method: 'POST',
        credentials: 'include',
        headers: expect.objectContaining({
          'Content-Type': 'application/json',
          'X-CSRF-Token': 'csrf-123',
        }),
      })
    );
  });

  it('reads existing csrfToken cookie without extra CSRF network call', async () => {
    document.cookie = 'csrfToken=cookie-csrf-999; path=/';
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(createJsonResponse({ success: true, data: { user: { name: 'Updated' } } }));

    await apiRequest('/users/profile', {
      method: 'PATCH',
      body: { name: 'Updated' },
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/users/profile',
      expect.objectContaining({
        method: 'PATCH',
        headers: expect.objectContaining({
          'X-CSRF-Token': 'cookie-csrf-999',
        }),
      })
    );
  });

  it('invokes unauthorizedHandler on 401 unless skipAuthRedirect is true', async () => {
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);

    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(createJsonResponse({ success: false, message: 'Unauthorized' }, 401))
      .mockResolvedValueOnce(createJsonResponse({ success: false, message: 'Unauthorized' }, 401));

    await expect(apiRequest('/auth/me', { skipAuthRedirect: true })).rejects.toBeInstanceOf(ApiError);
    expect(onUnauthorized).not.toHaveBeenCalled();

    await expect(apiRequest('/users/profile')).rejects.toMatchObject({
      status: 401,
      message: 'Unauthorized',
    });
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('force-refreshes CSRF token when requested', async () => {
    document.cookie = 'csrfToken=stale-token; path=/';
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      createJsonResponse({ success: true, data: { csrfToken: 'fresh-token' } })
    );

    const token = await ensureCsrfToken(true);
    expect(token).toBe('fresh-token');
  });

  it('caches csrfToken from JSON responses in memory for cross-origin mutations without document.cookie', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        createJsonResponse({
          success: true,
          data: { user: { id: 'u1', name: 'Arjun' }, csrfToken: 'json-csrf-777' },
        })
      )
      .mockResolvedValueOnce(createJsonResponse({ success: true, data: { transaction: { id: 'tx1' } } }, 201));

    await apiRequest('/auth/me');
    await apiRequest('/transactions', {
      method: 'POST',
      body: { type: 'expense', amount: '100', categoryId: 'c1', date: '2026-12-09' },
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/transactions',
      expect.objectContaining({
        method: 'POST',
        credentials: 'include',
        headers: expect.objectContaining({
          'X-CSRF-Token': 'json-csrf-777',
        }),
      })
    );
  });

  it('notifies slowServerHandler after 3 seconds and clears it when the request completes', async () => {
    vi.useFakeTimers();
    const slowHandler = vi.fn();
    setSlowServerHandler(slowHandler);

    let resolveFetch;
    vi.spyOn(globalThis, 'fetch').mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveFetch = resolve;
        })
    );

    const requestPromise = apiRequest('/auth/me', { skipAuthRedirect: true });

    await vi.advanceTimersByTimeAsync(2999);
    expect(slowHandler).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect(slowHandler).toHaveBeenCalledWith(true);

    resolveFetch(createJsonResponse({ success: true, data: { user: { id: 'u1' } } }));
    await requestPromise;

    expect(slowHandler).toHaveBeenLastCalledWith(false);
  });
});
