function backendCommand(watchBackend = false) {
  return watchBackend
    ? { args: ['--watch', 'src/server.js'], process: 'backend_watcher' }
    : { args: ['src/server.js'], process: 'backend' };
}

function startupErrorMessage(error, phase = 'startup') {
  const message = typeof error?.message === 'string' ? error.message : '';
  const occupiedPort = message.match(/^App port in use: (5102|5199)$/);
  if (occupiedPort) {
    const port = occupiedPort[1];
    const url = port === '5102' ? 'http://127.0.0.1:5102/api/health' : 'http://127.0.0.1:5199/';
    return `Port ${port} is already in use. RupeeFlow may already be running; check ${url}. If it is not responding, identify the process owning the port and stop that RupeeFlow launcher with Ctrl+C before retrying.`;
  }

  if (error?.code === 'EACCES' || error?.code === 'EPERM') {
    return `Windows denied access during ${phase}. Check permissions on the configured local project and database paths; do not change system security settings.`;
  }
  if (error?.code === 'EADDRINUSE') {
    return `A required local port is already in use during ${phase}. Check ports 27029, 5102, and 5199 and stop only the identified RupeeFlow launcher before retrying.`;
  }
  if (message === 'Original MongoDB unavailable') {
    return 'The guarded MongoDB instance is unavailable. Check that the configured MongoDB binary and original storage directory are present; do not initialize or replace the database.';
  }
  if (message === 'Database identity mismatch' || message === 'Expected collections missing') {
    return 'The configured MongoDB identity did not match the original local database. Startup stopped to protect existing data; do not bypass the guard.';
  }
  if (message === 'Backend did not become healthy') return 'The backend did not pass its database health check. Review the backend terminal output and sanitized local diagnostics.';
  if (message === 'Frontend did not become healthy') return 'The Vite frontend did not become ready on port 5199. Review the frontend terminal output and sanitized local diagnostics.';
  if (message === 'CSRF endpoint did not become ready') return 'The CSRF readiness check through Vite failed. Review backend/frontend output and sanitized local diagnostics; startup was not marked ready.';
  return `Startup failed during ${phase} (${error?.code || error?.name || 'unknown'}). Review the launcher output and sanitized log at work/dev-logs/rupeeflow-dev.jsonl.`;
}

module.exports = { backendCommand, startupErrorMessage };
