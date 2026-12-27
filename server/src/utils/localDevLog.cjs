const fs = require('node:fs');
const path = require('node:path');

const MAX_BYTES = 512 * 1024;
const MAX_BACKUPS = 3;
const MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;
const LOG_NAME = 'rupeeflow-dev.jsonl';
const SAFE_ERROR_TYPES = new Set(['AppError', 'ZodError', 'ValidationError', 'CastError', 'MongoNetworkError',
  'MongoServerSelectionError', 'MongooseServerSelectionError', 'MongoTimeoutError', 'MongoServerError',
  'SyntaxError', 'TypeError', 'ReferenceError', 'Error']);
const SAFE_NETWORK_CODES = new Set(['ECONNREFUSED', 'ECONNRESET', 'ECONNABORTED', 'ETIMEDOUT', 'EPIPE', 'EADDRINUSE',
  'EHOSTUNREACH', 'ENETUNREACH', 'ENOTFOUND', 'EAI_AGAIN', 'ERR_STREAM_DESTROYED']);
const ALLOWED_EVENTS = new Set(['launcher_start', 'launcher_exit', 'launcher_stop_requested', 'launcher_startup_failure',
  'database_identity_verified', 'process_start', 'process_spawn_error', 'process_exit', 'backend_start', 'backend_restart',
  'backend_database_connected', 'backend_listening', 'backend_ready', 'backend_process_exit', 'backend_startup_failure',
  'backend_error', 'backend_database_disconnected', 'frontend_ready', 'csrf_readiness_passed', 'csrf_readiness_failed',
  'api_request_failed', 'vite_proxy_error']);

function safeErrorType(error) {
  const name = typeof error?.name === 'string' ? error.name : '';
  return SAFE_ERROR_TYPES.has(name) ? name : 'Other';
}
function logPath() {
  if (process.env.NODE_ENV !== 'development') return null;
  const configured = process.env.RUPEEFLOW_DEV_LOG_DIR;
  const dir = typeof configured === 'string' && path.isAbsolute(configured)
    ? configured : path.join(__dirname, '..', '..', '..', 'work', 'dev-logs');
  return path.join(dir, LOG_NAME);
}
function rotate(file, nextBytes) {
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const now = Date.now();
    for (let index = 1; index <= MAX_BACKUPS; index += 1) {
      const backup = file + '.' + index;
      try { if (now - fs.statSync(backup).mtimeMs > MAX_AGE_MS) fs.unlinkSync(backup); } catch {}
    }
    let size = 0;
    try {
      const current = fs.statSync(file);
      if (now - current.mtimeMs > MAX_AGE_MS) fs.unlinkSync(file);
      else size = current.size;
    } catch {}
    if (size + nextBytes <= MAX_BYTES) return;
    try { fs.unlinkSync(file + '.' + MAX_BACKUPS); } catch {}
    for (let index = MAX_BACKUPS - 1; index >= 1; index -= 1) {
      try { fs.renameSync(file + '.' + index, file + '.' + (index + 1)); } catch {}
    }
    try { fs.renameSync(file, file + '.1'); } catch {}
  } catch {}
}
function writeEvent(event, fields = {}) {
  if (!ALLOWED_EVENTS.has(event)) return false;
  const file = logPath();
  if (!file) return false;
  const record = { at: new Date().toISOString(), event };
  if (typeof fields.runId === 'string' && /^[a-f0-9]{32}$/i.test(fields.runId)) record.runId = fields.runId;
  if (typeof fields.process === 'string' && ['backend', 'backend_watcher', 'frontend', 'frontend_proxy', 'mongodb'].includes(fields.process)) record.process = fields.process;
  if (typeof fields.signal === 'string' && ['SIGINT', 'SIGTERM', 'SIGKILL'].includes(fields.signal)) record.signal = fields.signal;
  if (typeof fields.requestId === 'string' && /^[a-f0-9-]{36}$/i.test(fields.requestId)) record.requestId = fields.requestId;
  if (typeof fields.method === 'string') record.method = /^(GET|POST|PUT|PATCH|DELETE|OPTIONS|HEAD)$/.test(fields.method) ? fields.method : 'OTHER';
  if (typeof fields.route === 'string') record.route = /^\/[a-zA-Z0-9_:/.-]{1,170}$/.test(fields.route) ? fields.route : '/api/[unmatched]';
  if (typeof fields.errorType === 'string') record.errorType = SAFE_ERROR_TYPES.has(fields.errorType) ? fields.errorType : 'Other';
  if (typeof fields.errorCode === 'string') record.errorCode = SAFE_NETWORK_CODES.has(fields.errorCode) ? fields.errorCode : 'OTHER';
  if (typeof fields.stage === 'string' && ['preflight','local configuration','port check','MongoDB startup','MongoDB identity check','backend startup','frontend startup','CSRF readiness'].includes(fields.stage)) record.stage = fields.stage;
  for (const key of ['status', 'port', 'exitCode']) if (Number.isInteger(fields[key])) record[key] = fields[key];
  const line = JSON.stringify(record) + '\n';
  rotate(file, Buffer.byteLength(line));
  try { fs.appendFileSync(file, line, { encoding: 'utf8', mode: 0o600 }); return true; } catch { return false; }
}
function recordBackendStartup(runId) {
  const file = logPath();
  let restarted = false;
  if (file && runId) {
    try {
      restarted = fs.readFileSync(file, 'utf8').split(/\r?\n/).slice(-200).some(line => {
        try { const row = JSON.parse(line); return row.runId === runId && ['backend_start', 'backend_restart'].includes(row.event); }
        catch { return false; }
      });
    } catch {}
  }
  writeEvent(restarted ? 'backend_restart' : 'backend_start', { runId, process: 'backend' });
}
module.exports = { MAX_BYTES, MAX_BACKUPS, MAX_AGE_MS, LOG_NAME, writeEvent, safeErrorType, recordBackendStartup };
