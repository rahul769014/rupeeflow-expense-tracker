import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearCachedCsrfToken, setUnauthorizedHandler } from '../services/apiClient.js';
import {
  fetchCurrentUser,
  forceSessionExpired,
  loginUser,
  logoutUser,
  registerUser,
  updateProfile,
} from '../store/slices/authSlice.js';
import { createAppStore } from '../store/store.js';

function createJsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('authSlice & Redux store', () => {
  beforeEach(() => {
    clearCachedCsrfToken();
    setUnauthorizedHandler(null);
    document.cookie = 'csrfToken=; Max-Age=0; path=/';
    vi.restoreAllMocks();
  });

  it('hydrates authenticated user from /api/auth/me', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      createJsonResponse({
        success: true,
        data: { user: { id: 'u1', name: 'Arjun Mehta', email: 'arjun@example.com' } },
      })
    );

    const store = createAppStore();
    await store.dispatch(fetchCurrentUser());

    const state = store.getState().auth;
    expect(state.authStatus).toBe('authenticated');
    expect(state.isAuthenticated).toBe(true);
    expect(state.user).toEqual({
      id: 'u1',
      name: 'Arjun Mehta',
      email: 'arjun@example.com',
    });
  });

  it('deduplicates concurrent session hydration requests', async () => {
    let resolveRequest;
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(
      () => new Promise((resolve) => { resolveRequest = resolve; })
    );
    const store = createAppStore();

    const first = store.dispatch(fetchCurrentUser());
    const duplicate = store.dispatch(fetchCurrentUser());
    expect(fetchMock).toHaveBeenCalledTimes(1);

    resolveRequest(createJsonResponse({
      success: true,
      data: { user: { id: 'synthetic-user', name: 'Synthetic', email: 'synthetic@example.test' } },
    }));
    await Promise.all([first, duplicate]);
    expect(store.getState().auth.authStatus).toBe('authenticated');
  });

  it('marks authStatus as unauthenticated when /api/auth/me returns 401 without setting expired toast', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      createJsonResponse({ success: false, message: 'Authentication required' }, 401)
    );

    const store = createAppStore();
    await store.dispatch(fetchCurrentUser());

    const state = store.getState();
    expect(state.auth.authStatus).toBe('unauthenticated');
    expect(state.auth.isAuthenticated).toBe(false);
    expect(state.auth.sessionExpiredMessage).toBeNull();
    expect(state.ui.toast).toBeNull();
  });

  it('logs in, updates profile, and logs out while rotating CSRF token', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      // initial csrf before login
      .mockResolvedValueOnce(createJsonResponse({ success: true, data: { csrfToken: 'csrf-1' } }))
      // POST /api/auth/login
      .mockResolvedValueOnce(
        createJsonResponse({
          success: true,
          data: { user: { id: 'u1', name: 'Arjun', email: 'arjun@example.com' } },
        })
      )
      // PATCH /api/users/profile
      .mockResolvedValueOnce(
        createJsonResponse({
          success: true,
          data: { user: { id: 'u1', name: 'Arjun Updated', email: 'arjun@example.com' } },
        })
      )
      // POST /api/auth/logout
      .mockResolvedValueOnce(createJsonResponse({ success: true, message: 'Logged out' }));

    const store = createAppStore();
    await store.dispatch(loginUser({ email: 'arjun@example.com', password: 'Password1' }));
    expect(store.getState().auth.isAuthenticated).toBe(true);

    await store.dispatch(updateProfile({ name: 'Arjun Updated' }));
    expect(store.getState().auth.user.name).toBe('Arjun Updated');

    await store.dispatch(logoutUser());
    expect(store.getState().auth.isAuthenticated).toBe(false);
    expect(store.getState().auth.authStatus).toBe('unauthenticated');
    expect(store.getState().auth.user).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it('stores fieldErrors when registration fails with 400', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(createJsonResponse({ success: true, data: { csrfToken: 'csrf-1' } }))
      .mockResolvedValueOnce(
        createJsonResponse(
          {
            success: false,
            message: 'Validation failed',
            errors: [{ field: 'email', message: 'Email already registered' }],
          },
          409
        )
      );

    const store = createAppStore();
    await store.dispatch(
      registerUser({
        name: 'Arjun',
        email: 'arjun@example.com',
        password: 'Password1',
        confirmPassword: 'Password1',
      })
    );

    const state = store.getState().auth;
    expect(state.isAuthenticated).toBe(false);
    expect(state.error).toBe('Validation failed');
    expect(state.fieldErrors).toEqual([{ field: 'email', message: 'Email already registered' }]);
  });

  it('sets sessionExpiredMessage when forceSessionExpired is dispatched', () => {
    const store = createAppStore({
      auth: {
        user: { id: 'u1', name: 'Arjun', email: 'arjun@example.com' },
        isAuthenticated: true,
        authStatus: 'authenticated',
        loading: false,
        profileLoading: false,
        passwordLoading: false,
        error: null,
        fieldErrors: [],
        sessionExpiredMessage: null,
      },
    });

    store.dispatch(forceSessionExpired());
    const state = store.getState().auth;
    expect(state.isAuthenticated).toBe(false);
    expect(state.authStatus).toBe('unauthenticated');
    expect(state.sessionExpiredMessage).toContain('session has expired');
  });
});
