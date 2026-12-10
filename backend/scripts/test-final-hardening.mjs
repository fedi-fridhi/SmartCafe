import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {currentSocketUser}=require('../dist/live/live-auth.js');
const {allowedMutationOrigin}=require('../dist/auth/request-origin.js');
const {tablePerformance}=require('../dist/orders/table-performance.js');
test('current live permission rejects changed roles, inactive users, changed email and revoked JWT',async()=>{
 let user={id:3,email:'staff@example.test',role:'serveur',active:true};let revoked=false;let verified=true;
 const jwt={verify:()=>({sub:3,email:'staff@example.test',role:'serveur',exp:Date.now()/1000+60})};
 const db={query:async()=>revoked?[1]:[],getRepository:()=>({findOneBy:async()=>user})};
 const check=()=>currentSocketUser(db,jwt,{isVerified:async()=>verified},'test');
 assert.equal((await check()).role,'serveur');
 user.role='gerant';await assert.rejects(check);user.role='serveur';
 user.active=false;await assert.rejects(check);user.active=true;
 user.email='changed@example.test';await assert.rejects(check);user.email='staff@example.test';
 verified=false;await assert.rejects(check);verified=true;revoked=true;await assert.rejects(check);
});
test('mutation origin independent of CORS response',()=>{
 const allowed=o=>o==='https://cafe.example.test';
 assert.equal(allowedMutationOrigin('POST','https://evil.test','cross-site','session',true,allowed),false);
 assert.equal(allowedMutationOrigin('POST','null',undefined,'session',true,allowed),false);
 assert.equal(allowedMutationOrigin('PATCH',undefined,'same-site','session',true,allowed),false);
 assert.equal(allowedMutationOrigin('DELETE',undefined,undefined,'session',true,allowed),false);
 assert.equal(allowedMutationOrigin('POST','https://cafe.example.test','same-origin','session',true,allowed),true);
 assert.equal(allowedMutationOrigin('GET',undefined,'cross-site',undefined,true,allowed),true);
});
test('table report separates payment dates from sales and matching costs; validates dates (SQL contract only)',async()=>{
 const db={query:async(sql,params)=>{assert.match(sql,/COALESCE\(s\.sales,0\)-COALESCE\(p\.refunds,0\)/);assert.match(sql,/SUM\(total\) AS sales FROM settled/);assert.match(sql,/netReceipts/);assert.match(sql,/FROM settled LEFT JOIN order_items/);assert.equal((sql.match(/\?/g)||[]).length,params.length);return []}};
 assert.deepEqual(await tablePerformance(db,'2026-12-01','2026-12-08'),[]);
 await assert.rejects(()=>tablePerformance(db,'2026-02-30','2026-12-08'));
});
const {configureGuestRateLimit,checkSharedGuestAttempts}=require('../dist/shared/guest-rate-limit.js');
const {socketClientIp}=require('../dist/auth/request-origin.js');
test('distributed quota uses one shared key, commits rejected attempts, and fails closed on DB errors',async()=>{
 const saved=process.env.JWT_SECRET;process.env.JWT_SECRET='test-only-credential-long-enough';let attempts=0;let key;let failed=false;
 const db={query:async()=>[],transaction:async fn=>{if(failed)throw Error('DB unavailable');return fn({query:async(sql,args)=>{if(sql.includes('INSERT INTO guest_rate_windows')){assert.match(args[0],/^[a-f0-9]{64}$/);if(key)assert.equal(args[0],key);key=args[0];attempts++;return [];}assert.match(sql,/FOR UPDATE/);return [{attempts}];}});}};
 try {configureGuestRateLimit(db);await checkSharedGuestAttempts('email','person@example.test',2);await checkSharedGuestAttempts('email','person@example.test',2);await assert.rejects(()=>checkSharedGuestAttempts('email','person@example.test',2),e=>e.getStatus()===429);assert.equal(attempts,3);failed=true;await assert.rejects(()=>checkSharedGuestAttempts('email','person@example.test',2),/DB unavailable/);}finally{configureGuestRateLimit(undefined);if(saved===undefined)delete process.env.JWT_SECRET;else process.env.JWT_SECRET=saved;}
});
test('session epoch invalidates old tokens even after account reactivation',async()=>{
 const user={id:1,email:'staff@example.test',role:'serveur',active:true,sessionVersion:2};
 const db={query:async()=>[],getRepository:()=>({findOneBy:async()=>user})};const v={isVerified:async()=>true};
 const jwt={verify:()=>({sub:1,email:user.email,role:user.role,sv:1,exp:Date.now()/1000+60})};
 await assert.rejects(()=>currentSocketUser(db,jwt,v,'old-token'));
 jwt.verify=()=>({sub:1,email:user.email,role:user.role,sv:2,exp:Date.now()/1000+60});assert.equal((await currentSocketUser(db,jwt,v,'new-token')).id,1);
});
test('trusted socket forwarding selects rightmost trusted chain and ignores forwarded addresses locally',()=>{
 assert.equal(socketClientIp('127.0.0.1','198.51.100.2, 10.20.1.5',0),'127.0.0.1');
 assert.equal(socketClientIp('127.0.0.1','192.0.2.1, 198.51.100.2, 10.20.1.5',2),'198.51.100.2');
 assert.equal(socketClientIp('127.0.0.1','invalid, 10.20.1.5',2),'127.0.0.1');
});
test('external runtime secret configuration requires HTTPS, SMTP and TLS Redis for ASG',async()=>{
 const {runtimeEnv}=await import('./write-runtime-env.mjs');
 const secrets={DB_PASSWORD:'test-only#password',JWT_SECRET:'j'.repeat(40),MAIL_OUTBOX_SECRET:'m'.repeat(40),SMTP_HOST:'smtp.example.test',SMTP_USER:'user@example.test',SMTP_PASSWORD:'test only',SMTP_FROM:'SmartCafe <user@example.test>',REDIS_URL:'rediss://:test@cache.example.test:6379'};
 const config={dbHost:'db.example.test',dbUser:'smartcafe_user',publicUrl:'https://cafe.example.test',bucket:'bucket-example',region:'us-east-1',requireRedis:true};
 const env=runtimeEnv(secrets,config);assert.match(env,/NODE_ENV='production'/);assert.match(env,/SMTP_PORT='587'/);assert.match(env,/TRUST_PROXY_HOPS='2'/);assert.match(env,/REDIS_URL='rediss:\/\//);
 assert.throws(()=>runtimeEnv({...secrets,REDIS_URL:'redis://cache'},config),/Redis TLS/);
 assert.throws(()=>runtimeEnv({...secrets,SMTP_PASSWORD:''},config),/SMTP_PASSWORD/);
 assert.throws(()=>runtimeEnv(secrets,{...config,publicUrl:'http://example.test'}),/HTTPS/);
 assert.throws(()=>runtimeEnv({...secrets,SMTP_USER:'a\nBAD=true'},config),/invalide/);
});
test('healthz probes database and exposes no internal error details',async()=>{
 const {AppController}=require('../dist/app.controller.js');
 const ok=new AppController({getHello:()=> 'Hello World!'},{query:async(sql)=>{assert.equal(sql,'SELECT 1');return [{1:1}];}});assert.deepEqual(await ok.health(),{status:'ok'});assert.equal(ok.getHello(),'Hello World!');
 const broken=new AppController({}, {query:async()=>{throw Error('private DB details');}});
 await assert.rejects(()=>broken.health(),e=>e.getStatus()===503&&!e.message.includes('private'));
});
