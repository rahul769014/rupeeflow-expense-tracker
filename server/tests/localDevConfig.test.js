import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(import.meta.url);
const { backendCommand, startupErrorMessage } = require(path.join(root, 'scripts/local-dev-config.cjs'));
const packageScripts = require(path.join(root, 'package.json')).scripts;
const startCommand = fs.readFileSync(path.join(root, 'Start-RupeeFlow.cmd'), 'utf8');

describe('guarded local backend process mode', () => {
  it('uses a stable backend by default and keeps watching opt-in', () => {
    expect(backendCommand()).toEqual({ args: ['src/server.js'], process: 'backend' });
    expect(backendCommand(true)).toEqual({ args: ['--watch', 'src/server.js'], process: 'backend_watcher' });
    expect(packageScripts['dev:local']).toBe('node scripts/local-dev.cjs');
    expect(packageScripts['dev:local:watch']).toBe('node scripts/local-dev.cjs --watch-backend');
  });

  it('keeps the double-click launcher foreground-attached for Ctrl+C shutdown', () => {
    expect(startCommand).toContain('call npm.cmd run dev:local');
    expect(startCommand).toContain('set "RUPEEFLOW_OPEN_BROWSER=1"');
    expect(startCommand).not.toContain('Start-Process');
  });

  it('explains an occupied RupeeFlow port without exposing arbitrary errors', () => {
    expect(startupErrorMessage(new Error('App port in use: 5102'), 'port check'))
      .toContain('Port 5102 is already in use');
    expect(startupErrorMessage(Object.assign(new Error('private path or secret'), { code: 'EACCES' }), 'local configuration'))
      .toContain('Windows denied access');
    expect(startupErrorMessage(new Error('private path or secret'), 'preflight'))
      .not.toContain('private path or secret');
  });
});
