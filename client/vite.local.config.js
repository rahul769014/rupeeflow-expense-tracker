import { mergeConfig } from 'vite';
import { randomUUID } from 'node:crypto';
import base from './vite.config.js';
import devLog from '../server/src/utils/localDevLog.cjs';

const SAFE_NETWORK_CODES = new Set(['ECONNREFUSED', 'ECONNRESET', 'ECONNABORTED', 'ETIMEDOUT', 'EPIPE',
  'EHOSTUNREACH', 'ENETUNREACH', 'ENOTFOUND', 'EAI_AGAIN', 'ERR_STREAM_DESTROYED']);
const LOGGABLE_API_ROUTES = new Set(['/api/auth/login', '/api/auth/register', '/api/auth/logout',
  '/api/auth/me', '/api/auth/csrf-token']);

export function createLocalApiProxy(target = 'http://127.0.0.1:5102') {
  return {
    '/api': {
      target,
      changeOrigin: true,
      configure(proxy) {
        proxy.on('error', (error, request, response) => {
          const requestId = randomUUID();
          const pathname = String(request?.url || '').split('?', 1)[0];
          const route = LOGGABLE_API_ROUTES.has(pathname) ? pathname : '/api/[proxy]';
          devLog.writeEvent('vite_proxy_error', {
            requestId, method: request?.method, route,
            errorCode: SAFE_NETWORK_CODES.has(error?.code) ? error.code : 'OTHER', status: 503,
            process: 'frontend_proxy',
          });
          if (!response || response.destroyed || response.writableEnded) return;
          const payload = JSON.stringify({ success: false, message: 'Backend temporarily unavailable. Please try again.', requestId });
          if (response.headersSent) { response.end(); return; }
          response.writeHead(503, {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
            'X-Request-ID': requestId,
            'Connection': 'close',
          });
          response.end(payload);
        });
      },
    },
  };
}

export default mergeConfig(base, {
  server: { host: '127.0.0.1', port: 5199, strictPort: true, proxy: createLocalApiProxy() },
});
