import { randomUUID } from 'node:crypto';
import devLog from '../../../scripts/local-dev-log.cjs';

function routeForLog(req) {
  const routePath = typeof req.route?.path === 'string' ? req.route.path : null;
  const base = typeof req.baseUrl === 'string' ? req.baseUrl : '';
  const route = routePath ? base + routePath : '/api/[unmatched]';
  return /^\/[a-zA-Z0-9_:/.-]{1,170}$/.test(route) ? route : '/api/[unmatched]';
}

export function requestDiagnostics(req, res, next) {
  if (process.env.NODE_ENV !== 'development' || !req.path.startsWith('/api/')) return next();
  req.requestId = randomUUID();
  res.setHeader('X-Request-ID', req.requestId);
  const originalEnd = res.end;
  res.end = function diagnosticEnd(...args) {
    if (!req.diagnosticRoute) req.diagnosticRoute = routeForLog(req);
    return originalEnd.apply(this, args);
  };
  res.once('finish', () => {
    if (res.statusCode >= 400) devLog.writeEvent('api_request_failed', {
      requestId: req.requestId, method: req.method,
      route: req.diagnosticRoute || '/api/[unmatched]', status: res.statusCode,
    });
  });
  return next();
}
