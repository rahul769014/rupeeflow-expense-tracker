import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loginUserApi } from '../services/authService.js';
import { clearCachedCsrfToken } from '../services/apiClient.js';

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { 'Content-Type': 'application/json' },
});

describe('login recovery', () => {
  beforeEach(() => {
    clearCachedCsrfToken();
    document.cookie = 'csrfToken=fixture; path=/';
  });
  afterEach(() => {
    document.cookie = 'csrfToken=; Max-Age=0; path=/';
    clearCachedCsrfToken();
    vi.unstubAllGlobals();
  });

  it('retries a non-JSON proxy failure once and uses the returned CSRF token', async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(new Response('<html>Proxy unavailable</html>', { status: 500 }))
      .mockResolvedValueOnce(json({ data: { user: { id: 'test' }, csrfToken: 'rotated' } }));
    vi.stubGlobal('fetch', fetch);
    await expect(loginUserApi({ email: 'test@example.test', password: 'test-input' })).resolves.toEqual({ id: 'test' });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch.mock.calls.every(([url]) => String(url).endsWith('/auth/login'))).toBe(true);
  });

  it('does not retry rejected credentials', async () => {
    const fetch = vi.fn().mockResolvedValue(json({ message: 'Invalid email or password' }, 401));
    vi.stubGlobal('fetch', fetch);
    await expect(loginUserApi({ email: 'test@example.test', password: 'test-input' })).rejects.toMatchObject({ status: 401 });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('does not make a second CSRF request after successful login', async () => {
    const fetch = vi.fn().mockResolvedValue(json({ data: { user: { id: 'test' }, csrfToken: 'rotated' } }));
    vi.stubGlobal('fetch', fetch);
    await loginUserApi({ email: 'test@example.test', password: 'test-input' });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
