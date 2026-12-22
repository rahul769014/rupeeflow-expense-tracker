const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {config,root,connect,verify}=require('./local-storage.cjs');
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function inventory(c){
  const result={};
  for(const collection of await c.db.listCollections().toArray()){
    if(collection.type!=='collection') throw Error('Unsupported collection');
    const col=c.db.collection(collection.name);
    const hash=crypto.createHash('sha256');
    let count=0;
    for await(const doc of col.find({}, {raw:true}).sort({_id:1})){
      hash.update(doc);count++;
    }
    result[collection.name]={count,digest:hash.digest('hex'),indexes:(await col.indexes()).map(i=>i.name).sort()};
  }
  return Object.fromEntries(Object.entries(result).sort(([a],[b])=>a.localeCompare(b)));
}
function copyStorage(from,to){
  fs.cpSync(from,to,{recursive:true,errorOnExist:true,force:false,
    filter:p=>!['mongod.lock','WiredTiger.lock','diagnostic.data'].includes(path.basename(p))});
}
function backupRoot(){
  fs.mkdirSync(config.backupDir,{recursive:true,mode:0o700});
  const dir=fs.realpathSync(config.backupDir);
  for(const forbidden of [root,config.dbPath]){
    const rel=path.relative(fs.realpathSync(forbidden),dir);
    if(!rel || (!rel.startsWith('..'+path.sep)&&!path.isAbsolute(rel)))throw Error('Unsafe backup destination');
  }
  return dir;
}
async function backup(){
  const c=await connect();
  let locked=false;
  try{
    await verify(c);
    const dir=fs.mkdtempSync(path.join(backupRoot(),'backup-'));
    const admin=c.db.admin();
    await admin.command({fsync:1,lock:true});locked=true;
    const contents=await inventory(c);
    copyStorage(config.dbPath,path.join(dir,'data'));
    fs.writeFileSync(path.join(dir,'manifest.json'),JSON.stringify({replicaId:config.replicaId,contents}),{mode:0o600});
    console.log('Backup completed',path.basename(dir));
  }finally{try{if(locked)await c.db.admin().command({fsyncUnlock:1})}finally{await c.close()}}
}
async function restore(id){
  if(!/^backup-[a-zA-Z0-9]+$/.test(id||''))throw Error('Supply a backup directory name');
  const parent=backupRoot(),dir=path.join(parent,id);
  const manifest=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json')));
  if(manifest.replicaId!==config.replicaId)throw Error('Backup belongs to another replica set');
  const copy=fs.mkdtempSync(path.join(parent,'restore-'));
  const data=path.join(copy,'data');
  copyStorage(path.join(dir,'data'),data);
  const child=spawn(config.mongod,['--dbpath',data,'--bind_ip','127.0.0.1','--port','27031','--logpath',path.join(copy,'restore.log')],{windowsHide:true,stdio:'ignore'});
  const finished=once(child,'exit');
  let c;
  try{
    for(let i=0;i<15&&child.exitCode===null;i++){
      try{c=await connect('mongodb://127.0.0.1:27031/rupeeflow_dev?directConnection=true');break}catch{await sleep(350)}
    }
    if(!c)throw Error('Restore instance unavailable');
    const admin=c.db.admin(),opts=await admin.command({getCmdLineOpts:1});
    if(fs.realpathSync(opts.parsed.storage.dbPath)!==fs.realpathSync(data))throw Error('Wrong restore instance');
    const contents=await inventory(c);
    if(JSON.stringify(contents)!==JSON.stringify(manifest.contents))throw Error('Restored documents or indexes differ');
    console.log('Restore verified for all collections, including',contents.users.count,'users and',contents.transactions.count,'transactions');
    await admin.command({shutdown:1,force:true}).catch(()=>{});
    await finished;
  }finally{
    if(c)await c.close();
    if(child.exitCode===null){child.kill();await once(child,'exit').catch(()=>{})}
    const resolved=fs.realpathSync(copy),relative=path.relative(parent,resolved);
    if(path.basename(resolved).startsWith('restore-')&&relative&&!relative.startsWith('..'+path.sep)&&!path.isAbsolute(relative))
      fs.rmSync(resolved,{recursive:true,force:true});
  }
}
const action=process.argv[2];
(action==='backup'?backup():action==='verify'?restore(process.argv[3]):Promise.reject(Error('Unknown action')))
.catch(e=>{console.error(e.message);process.exitCode=1});
