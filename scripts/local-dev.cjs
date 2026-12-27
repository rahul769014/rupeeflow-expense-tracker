if (process.version !== 'v24.24.0') {
  console.error('RupeeFlow local startup requires portable Node.js v24.24.0. Use Start-RupeeFlow.cmd or select the local runtime in this PowerShell process.');
  process.exit(1);
}
const {spawn} = require('node:child_process');
const net = require('node:net');
const path = require('node:path');
const {randomBytes} = require('node:crypto');
const {root, config, uri, connect, verify, checkFiles} = require('./local-storage.cjs');
const {backendCommand, startupErrorMessage} = require('./local-dev-config.cjs');
const devLog = require('../server/src/utils/localDevLog.cjs');
const {verifyCsrfEndpoint} = require('./dev-readiness.cjs');
const wait = ms=>new Promise(resolve=>setTimeout(resolve,ms));
const children = new Set();
let stopping = false;
let mongoChild = null;
let startupPhase = 'preflight';
const runId = randomBytes(16).toString('hex');
const watchBackend = process.argv.includes('--watch-backend');
process.env.NODE_ENV = 'development';
process.env.RUPEEFLOW_DEV_LOG_DIR = path.join(root, 'work', 'dev-logs');
process.env.RUPEEFLOW_DEV_RUN_ID = runId;
devLog.writeEvent('launcher_start', {runId});
process.once('exit', code=>devLog.writeEvent('launcher_exit', {runId, exitCode:code}));
function launch(file,args,cwd,env=process.env,role='child') {
  const child = spawn(file,args,{cwd,env,stdio:'inherit',windowsHide:true});
  children.add(child);
  devLog.writeEvent('process_start', {runId, process:role});
  child.on('error',()=>{devLog.writeEvent('process_spawn_error', {runId, process:role});void stop(1)});
  child.on('exit',(code,signal)=>{devLog.writeEvent('process_exit', {runId, process:role, exitCode:code, signal});children.delete(child);if(!stopping)stop(1)});
  return child;
}
async function waitForExit(child, timeoutMs=5000) {
  if(!child || child.exitCode !== null) return true;
  return Promise.race([new Promise(resolve=>child.once('exit',()=>resolve(true))),wait(timeoutMs).then(()=>false)]);
}
async function stop(code) {
  if(stopping) return;
  stopping=true;
  process.exitCode=code;
  devLog.writeEvent('launcher_stop_requested', {runId, exitCode:code});
  const appChildren=[...children].filter(child=>child!==mongoChild);
  for(const child of appChildren) if(child.exitCode===null) child.kill('SIGINT');
  await Promise.all(appChildren.map(child=>waitForExit(child)));
  if(mongoChild?.exitCode===null) {
    try {
      const connection=await connect();
      try { await connection.db.admin().command({shutdown:1,force:true}); } finally { await connection.close().catch(()=>{}); }
    } catch {}
    const stopped=await waitForExit(mongoChild,8000);
    if(!stopped) {
      console.error('MongoDB did not confirm a graceful shutdown; leaving it running to protect its data.');
      mongoChild.unref();
    }
  }
}
function openBrowserAfterReadiness() {
  if (process.env.RUPEEFLOW_OPEN_BROWSER !== '1') return;
  const opener = spawn(process.env.ComSpec || 'cmd.exe', ['/d', '/c', 'start', '', 'http://127.0.0.1:5199/'], {
    cwd: root,
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  });
  opener.once('error', () => {
    console.error('Could not open the browser automatically. Open http://127.0.0.1:5199/ manually.');
    devLog.writeEvent('browser_open_failed', {runId});
  });
  opener.unref();
  devLog.writeEvent('browser_open_requested', {runId});
}
function probePort(port,host,options={}) {
  return new Promise((resolve,reject)=>{
    const probe=net.createServer();
    probe.once('error',error=>error.code==='EADDRINUSE'?resolve(true):reject(error));
    probe.listen({host,port,exclusive:true,...options},()=>probe.close(error=>error?reject(error):resolve(false)));
  });
}
async function listening(port) {
  if(await probePort(port,'127.0.0.1')) return true;
  return probePort(port,'::',{ipv6Only:false});
}
async function start() {
  startupPhase = 'local configuration';
  checkFiles();
  startupPhase = 'port check';
  for(const port of [5102,5199]) {
    if(await listening(port)) {
      const error = Error('App port in use: '+port);
      error.code = 'EADDRINUSE';
      throw error;
    }
  }
  startupPhase = 'MongoDB startup';
  if(!await listening(27029)) {
    mongoChild=launch(config.mongod,['--dbpath',config.dbPath,'--port','27029','--replSet','rupeeDev','--bind_ip','127.0.0.1','--logpath',path.join(config.dbPath,'mongod-local.log'),'--logappend'],root,process.env,'mongodb');
  }
  startupPhase = 'MongoDB identity check';
  let connection;
  for(let i=0;i<15&&!stopping;i++) {
    try { connection=await connect();break; } catch { await wait(350); }
  }
  if(!connection) throw Error('Original MongoDB unavailable');
  try {
    for(let i=0;i<60;i++) {
      if((await connection.db.admin().command({hello:1})).isWritablePrimary) break;
      await wait(250);
    }
    await verify(connection);
    devLog.writeEvent('database_identity_verified', {runId});
  } finally { await connection.close(); }
  const env={...process.env,NODE_ENV:'development',HOST:'127.0.0.1',PORT:'5102',MONGO_URI:uri,
    CLIENT_URL:'http://127.0.0.1:5199,http://localhost:5199',JWT_SECRET:randomBytes(48).toString('hex'),
    RUPEEFLOW_DEV_LOG_DIR:path.join(root,'work','dev-logs'),RUPEEFLOW_DEV_RUN_ID:runId};
  const backendStart = backendCommand(watchBackend);
  startupPhase = 'backend startup';
  launch(process.execPath,backendStart.args,path.join(root,'server'),env,backendStart.process);
  let backendHealthy=false;
  for(let i=0;i<100&&!stopping;i++) {
    try { backendHealthy=(await (await fetch('http://127.0.0.1:5102/api/health',{signal:AbortSignal.timeout(1000)})).json()).data?.database==='connected'; } catch {}
    if(backendHealthy) break;
    await wait(250);
  }
  if(!backendHealthy) throw Error('Backend did not become healthy');
  devLog.writeEvent('backend_ready', {runId, port:5102});
  startupPhase = 'frontend startup';
  launch(process.execPath,['node_modules/vite/bin/vite.js','--config','vite.local.config.js','--configLoader','native'],path.join(root,'client'),process.env,'frontend');
  let frontendHealthy=false;
  for(let i=0;i<60&&!stopping;i++) {
    try { frontendHealthy=(await fetch('http://127.0.0.1:5199/',{signal:AbortSignal.timeout(1000)})).ok; } catch {}
    if(frontendHealthy) break;
    await wait(250);
  }
  if(!frontendHealthy) throw Error('Frontend did not become healthy');
  devLog.writeEvent('frontend_ready', {runId, port:5199});
  startupPhase = 'CSRF readiness';
  let csrfReady=false;
  for(let i=0;i<60&&!stopping;i++) {
    csrfReady=await verifyCsrfEndpoint('http://127.0.0.1:5199/api/auth/csrf-token');
    if(csrfReady) break;
    await wait(250);
  }
  if(!csrfReady) {
    devLog.writeEvent('csrf_readiness_failed', {runId});
    throw Error('CSRF endpoint did not become ready');
  }
  devLog.writeEvent('csrf_readiness_passed', {runId});
  openBrowserAfterReadiness();
}
process.once('SIGINT',()=>{void stop(0)});
process.once('SIGTERM',()=>{void stop(0)});
start().catch(e=>{devLog.writeEvent('launcher_startup_failure', {runId, errorType:devLog.safeErrorType(e), errorCode:e?.code, stage:startupPhase});console.error('Local startup failed:',startupErrorMessage(e,startupPhase));void stop(1)});
