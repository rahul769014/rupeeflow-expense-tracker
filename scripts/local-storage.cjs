const fs = require('node:fs');
const path = require('node:path');
const mongoose = require('../server/node_modules/mongoose');
const root = path.resolve(__dirname, '..');
const config = JSON.parse(fs.readFileSync(path.join(root, '.env.local-dev.json'), 'utf8'));
const uri = 'mongodb://127.0.0.1:27029/rupeeflow_dev?replicaSet=rupeeDev&directConnection=true';
function checkFiles() {
  if (!path.isAbsolute(config.dbPath) || !path.isAbsolute(config.mongod) || !path.isAbsolute(config.backupDir))
    throw Error('Local database paths must be absolute');
  for (const file of [config.mongod, path.join(config.dbPath,'WiredTiger')]) fs.accessSync(file);
  if (!/^[a-f0-9]{24}$/.test(config.replicaId)) throw Error('Invalid local storage configuration');
}
async function connect(uriToUse = uri) {
  return mongoose.createConnection(uriToUse, {serverSelectionTimeoutMS:2500,autoIndex:false,autoCreate:false}).asPromise();
}
async function verify(c) {
  checkFiles();
  const admin = c.db.admin();
  const [hello, opts, replica] = await Promise.all(['hello','getCmdLineOpts','replSetGetConfig'].map(key=>admin.command({[key]:1})));
  const configuredMember = replica.config.members.length === 1 &&
    replica.config.members[0].host === '127.0.0.1:27029';
  if (hello.setName !== 'rupeeDev' || !hello.isWritablePrimary ||
      hello.hosts?.join() !== '127.0.0.1:27029' || !configuredMember || opts.parsed.net.bindIp !== '127.0.0.1' ||
      fs.realpathSync(opts.parsed.storage.dbPath) !== fs.realpathSync(config.dbPath) ||
      String(replica.config.settings.replicaSetId) !== config.replicaId || c.name !== 'rupeeflow_dev')
    throw Error('Database identity mismatch');
  const collections = await c.db.listCollections({}, {nameOnly:true}).toArray();
  if (!['users','transactions'].every(name=>collections.some(row=>row.name===name))) throw Error('Expected collections missing');
}
module.exports = {root,config,uri,connect,verify,checkFiles};
