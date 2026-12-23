'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');

const projectRoot = path.resolve(__dirname, '..');
const runtimeDir = path.join(projectRoot, 'work', 'tools', 'node-v24.24.0-win-x64');
const requested = process.argv[2];
const isWindows = process.platform === 'win32';
const runtime = isWindows ? path.join(runtimeDir, 'node.exe') : process.execPath;

if (isWindows && !fs.existsSync(runtime)) {
  console.error('Required portable Node.js v24.24.0 is missing. Restore the verified runtime under work/tools.');
  process.exit(1);
}
if (!requested) {
  console.error('A project test/build entry point is required.');
  process.exit(2);
}
const target = path.resolve(process.cwd(), requested);
const relativeTarget = path.relative(projectRoot, target);
if (relativeTarget.startsWith('..') || path.isAbsolute(relativeTarget) || !fs.existsSync(target)) {
  console.error('The requested test/build entry point is missing or outside the project.');
  process.exit(2);
}
const version = spawnSync(runtime, ['--version'], { encoding: 'utf8', windowsHide: true });
const runtimeVersion = version.stdout?.trim() || '';
const isSupportedRuntime = isWindows
  ? runtimeVersion === 'v24.24.0'
  : /^v24\./.test(runtimeVersion);
if (version.status !== 0 || !isSupportedRuntime) {
  console.error(isWindows
    ? 'The verified portable runtime is not Node.js v24.24.0; refusing to fall back.'
    : 'Builds and tests require native Node.js 24 on this platform; refusing to use another major version.');
  process.exit(1);
}
const childRuntimeDir = isWindows ? runtimeDir : path.dirname(runtime);
const child = spawn(runtime, [target, ...process.argv.slice(3)], {
  cwd: process.cwd(),
  env: { ...process.env, PATH: `${childRuntimeDir}${path.delimiter}${process.env.PATH || ''}` },
  stdio: 'inherit',
  windowsHide: true,
});
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    if (!child.killed) child.kill(signal);
  });
}
child.once('error', () => {
  console.error('Could not launch the verified Node.js v24.24.0 test/build process.');
  process.exitCode = 1;
});
child.once('exit', (code, signal) => {
  process.exitCode = signal ? 1 : (code ?? 1);
});
