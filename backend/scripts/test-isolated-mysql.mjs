// Start a disposable loopback-only MySQL 8 instance, without a Windows service.
// Run from backend/. Set MYSQLD to the existing executable when it is outside PATH.
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname, resolve, basename } from 'node:path';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import mysql from 'mysql2/promise';

const binary = process.env.MYSQLD || 'mysqld';
const dir = await mkdtemp(join(tmpdir(), 'smartcafe-e2e-'));
const data = join(dir, 'data');
const secret = randomBytes(32).toString('hex');
const listener = createServer();
listener.listen(0,'127.0.0.1');
await once(listener,'listening');
const port = listener.address().port;
await new Promise(resolveClose=>listener.close(resolveClose));
const env = {...process.env, DB_DATABASE:'smartcafe_e2e', DB_USERNAME:'root', DB_PASSWORD:secret,
  DB_HOST:'127.0.0.1', DB_PORT:String(port), JWT_SECRET:randomBytes(32).toString('hex'),
  NODE_ENV:'test', SMTP_ENABLED:'false', REDIS_URL:'', S3_PRODUCT_IMAGES_BUCKET:''};
function run(file,args,timeout=120000) {
  const result=spawnSync(file,args,{env,stdio:'inherit',timeout,windowsHide:true});
  if(result.error) throw result.error;
  if(result.status!==0) throw new Error(basename(file)+' terminé avec le code '+result.status);
}
let server, connection, stopped;
try {
  run(binary,['--no-defaults','--initialize-insecure','--datadir='+data]);
  const init=join(dir,'bootstrap.sql');
  await writeFile(init,"ALTER USER 'root'@'localhost' IDENTIFIED BY '"+secret+"';\n",{mode:0o600});
  server=spawn(binary,['--no-defaults','--datadir='+data,'--bind-address=127.0.0.1','--port='+port,
    '--mysqlx=OFF','--init-file='+init],{windowsHide:true,stdio:'ignore'});
  stopped=once(server,'exit');
  for(let i=0;i<100 && server.exitCode===null;i++) {
    try {connection=await mysql.createConnection({host:'127.0.0.1',port,user:'root',password:secret,multipleStatements:true});break;}
    catch {await delay(200);}
  }
  if(!connection) throw new Error('Impossible de démarrer MySQL temporaire');
  await rm(init);
  const schema=await readFile(new URL('../../terraform-l5/scripts/schema-nouvelle-base.sql',import.meta.url),'utf8');
  await connection.query(schema.replaceAll('`smartcafe_db`','`smartcafe_e2e`'));
  // Simulate a prior installation interrupted after the first DDL in migration 036.
  await connection.query('ALTER TABLE products ADD COLUMN cost_price DECIMAL(6,2) NULL AFTER price');
  const [[before]]=await connection.query('SELECT COUNT(*) n FROM cafe_tables');
  run(process.execPath,['scripts/migrate-verification.mjs']);
  run(process.execPath,['scripts/migrate-verification.mjs']);
  const [[after]]=await connection.query('SELECT COUNT(*) n FROM cafe_tables');
  if (before.n!==after.n) throw new Error('Les tables du café ont changé pendant la migration');
  if (process.argv[2]==='--edge') {
    env.EDGE_PROFILE=join(dir,'edge');
    run(process.execPath,['scripts/test-edge-roles.mjs'],180000);
  } else {
    run(process.execPath,['--experimental-vm-modules','node_modules/jest/bin/jest.js','--config','test/jest-e2e.json','--runInBand','--detectOpenHandles','--verbose','--testTimeout=30000',...process.argv.slice(2)],180000);
  }
} finally {
  if(connection) {await connection.query('SHUTDOWN').catch(()=>{});await connection.end().catch(()=>{});}
  if(server && server.exitCode===null) {
    const timer=setTimeout(()=>server.kill(),5000);
    try {await stopped;} finally {clearTimeout(timer);}
  }
  if(dirname(resolve(dir))===resolve(tmpdir()) && basename(dir).startsWith('smartcafe-e2e-'))
    await rm(dir,{recursive:true,force:true,maxRetries:4,retryDelay:250});
}
