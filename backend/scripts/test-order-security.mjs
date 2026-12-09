import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {randomUUID} from 'node:crypto';
const require=createRequire(import.meta.url);require('reflect-metadata');
const {validateOrderLines,orderFingerprint,hashSecret,replayGuestCode,orderLimits}=require('../dist/orders/order-protection.js');
const {OrderRateLimit}=require('../dist/orders/order-rate-limit.js');
const {GuestVerificationService}=require('../dist/reservations/guest-verification.service.js');
const {sealGuestScope,openGuestScope,saveGuestSession,loadGuestSession,clearGuestSession}=require('../dist/auth/guest-session.js');
const {revokeAuthSession,isRevoked}=require('../dist/auth/session-revocation.js');
const {OrdersService}=require('../dist/orders/orders.service.js');
const {receiptPdf}=require('../dist/orders/receipt-pdf.js');
const key=randomUUID();const code='ABCDEFGH23456789';const valid={guestName:'Test Guest',tableId:3,tableCode:code,requestKey:key,items:[{productId:'a',quantity:2}]};
process.env.JWT_SECRET='only-local-test-secret';delete process.env.REDIS_URL;
test('order line caps reject 10,000 coffees, duplicate-line bypass, zero, negative, fractional, empty and excess total',()=>{
 for(const items of [[{productId:'a',quantity:10000}],[{productId:'a',quantity:6},{productId:'a',quantity:5}],[{productId:'a',quantity:0}],[{productId:'a',quantity:-1}],[{productId:'a',quantity:1.5}],[],Array.from({length:4},(_,i)=>({productId:String(i),quantity:10}))])assert.throws(()=>validateOrderLines({...valid,items}));
 assert.equal(validateOrderLines(valid).get('a'),2);assert.equal(validateOrderLines({...valid,items:[{productId:'a',quantity:20}]},true).get('a'),20);
});
test('private guest order replay is deterministic and isolated by scope; fingerprints detect modified payloads',()=>{
 assert.equal(replayGuestCode(key,'a'),replayGuestCode(key,'a'));assert.notEqual(replayGuestCode(key,'a'),replayGuestCode(key,'b'));assert.match(replayGuestCode(key,'a'),/^[A-HJ-NP-Z2-9]{10}$/);assert.notEqual(orderFingerprint(valid),orderFingerprint({...valid,items:[{productId:'a',quantity:3}]}));
});
test('all account emails, including inactive staff, are blocked before OTP creation/verification/consumption',async()=>{
 process.env.SMTP_ENABLED='true';let sends=0;for(const role of ['gerant','serveur','barista','admin','client']){
 const manager={query:async(sql,args)=>{assert.match(sql,/FROM users/);assert.deepEqual(args,['staff@example.test']);return [{id:1,role,active:false}];}};
 const service=new GuestVerificationService({transaction:fn=>fn(manager)},{sendVerificationCode:async()=>sends++});
 await assert.rejects(()=>service.request(' STAFF@example.test '),/réservée au personnel|Connectez-vous/);await assert.rejects(()=>service.verify('staff@example.test','123456'),/réservée au personnel|Connectez-vous/);await assert.rejects(()=>service.consume(manager,'staff@example.test','a'.repeat(64)),/réservée au personnel|Connectez-vous/);
 }assert.equal(sends,0);delete process.env.SMTP_ENABLED;
});
test('opaque guest cookie and encrypted DB scope can be restored only with the original token, then revoked',async()=>{
 const rows=new Map(),cookies={};let cipher;
 const db={query:async(sql,p=[])=>{if(sql.startsWith('DELETE FROM guest_tracking_sessions WHERE token_hash'))rows.delete(p[0]);else if(sql.startsWith('INSERT INTO guest_tracking_sessions')){cipher=p[2];rows.set(p[0],{encrypted_scope:p[2]});}else if(sql.startsWith('SELECT encrypted_scope'))return rows.has(p[0])?[rows.get(p[0])]:[];return [];}};
 const res={cookie:(n,v,opt)=>{assert.equal(opt.httpOnly,true);assert.equal(opt.sameSite,'lax');cookies[n]=v;},clearCookie:n=>delete cookies[n]};const req={cookies};const scope={reference:'SC-1234567890',code:'ABCD234567'};
 await saveGuestSession(db,req,res,'booking',scope);assert.equal(Object.keys(cookies).length,1);assert.ok(!cipher.includes(scope.code));assert.deepEqual(await loadGuestSession(db,req,'booking'),scope);assert.equal(await loadGuestSession(db,{cookies:{}},'booking'),null);const stolen={cookies:{...cookies}};await clearGuestSession(db,req,res);assert.equal(await loadGuestSession(db,stolen,'booking'),null);assert.throws(()=>openGuestScope(sealGuestScope(scope).slice(0,-8)+'AAAAAA=='));
});
test('logout revokes JWT by hash until expiry, never stores the raw token',async()=>{
 const hashes=new Set();const db={query:async(sql,p=[])=>{if(sql.startsWith('INSERT IGNORE')){assert.equal(p[0],hashSecret('token'));hashes.add(p[0]);}if(sql.startsWith('SELECT 1'))return hashes.has(p[0])?[{ok:1}]:[];return [];}};
 await revokeAuthSession(db,{verify:()=>({exp:Math.floor(Date.now()/1000)+120})},'token');assert.equal(await isRevoked(db,'token'),true);assert.equal(await isRevoked(db,'different'),false);
});
test('rate limiter fallback rejects repeated requests but not a different IP',async()=>{
 const old=process.env.ORDER_IP_RATE_LIMIT_PER_MINUTE;process.env.ORDER_IP_RATE_LIMIT_PER_MINUTE='2';const limiter=new OrderRateLimit();try{await limiter.check('test-a');await limiter.check('test-a');await assert.rejects(()=>limiter.check('test-a'),e=>e.getStatus()===429);await limiter.check('test-b');}finally{limiter.onModuleDestroy();if(old===undefined)delete process.env.ORDER_IP_RATE_LIMIT_PER_MINUTE;else process.env.ORDER_IP_RATE_LIMIT_PER_MINUTE=old;}
});
function mockOrder({authorized=true,pending=0,rates=0,prior=null}={}){
 const calls=[];const occupation=new Date('2026-12-08T10:00:00Z');const scope=hashSecret(`guest:3:${hashSecret(code)}`);const order={id:19,reference:'CMD-TEST',guestName:'Test Guest',tableId:3,clientId:null,status:'en_attente',paymentStatus:'non_paye',createdAt:occupation,total:4};
 const manager={query:async(sql,params)=>{calls.push(sql);if(sql.includes('SELECT * FROM cafe_tables'))return [{id:3,status:'occupee',archived:0,cleanliness:'propre',occupied_since:occupation}];if(sql.includes('FROM table_email_access'))return authorized?[{token_hash:hashSecret(code)}]:[];if(sql.includes('FROM order_submissions WHERE request_key'))return prior?[{scope_hash:scope,request_hash:orderFingerprint(valid),order_id:19}]:[];if(sql.includes('FROM order_approvals')&&sql.includes('request_key=?'))return [];if(sql.includes('COUNT(*) n FROM orders'))return [{n:pending}];if(sql.includes('COUNT(*) n,COALESCE(SUM(amount)'))return [{n:0,amount:0}];if(sql.includes('COUNT(*) AS ten'))return [{ten:rates,minute:rates}];throw new Error('unexpected SQL '+sql);},findOneBy:async()=>order,findBy:async()=>[{productId:'a',quantity:2}]};
 const runner={manager,connect:async()=>{},startTransaction:async()=>{},commitTransaction:async()=>calls.push('COMMIT'),rollbackTransaction:async()=>calls.push('ROLLBACK'),release:async()=>{}};const service=new OrdersService({}, {},{createQueryRunner:()=>runner},{},{});return {service,calls};
}
test('invalid table code fails before stock or order writes',async()=>{const {service,calls}=mockOrder({authorized:false});await assert.rejects(()=>service.create(valid,null,null),e=>e.getStatus()===403);assert.ok(calls.includes('ROLLBACK'));assert.equal(calls.length,3);});
test('pending/table rate caps reject before reading products',async()=>{for(const opts of [{pending:orderLimits().pending},{rates:orderLimits().minute}]){const {service,calls}=mockOrder(opts);await assert.rejects(()=>service.create(valid,null,null),e=>e.getStatus()===429);assert.ok(calls.includes('ROLLBACK'));assert.ok(!calls.some(s=>s.includes('products')));}});
test('idempotent retry returns the prior authorized order without writes or duplicate notification',async()=>{const {service,calls}=mockOrder({prior:true});const result=await service.create(valid,null,null);assert.equal(result.id,19);assert.equal(result.replayed,true);assert.equal(result.trackingToken,replayGuestCode(key,hashSecret(`guest:3:${hashSecret(code)}`)));assert.equal(calls.filter(c=>c==='COMMIT').length,1);assert.ok(!calls.some(s=>s.startsWith('INSERT')||s.startsWith('UPDATE')));});
test('PDF produces A4 pages for many line items',async()=>{const payment={id:1,kind:'payment',amount:50,tip:3,method:'especes',createdAt:new Date()};const order={reference:'CMD-TEST',tableNumber:2,total:100,customerName:'Client Test',payments:[payment],items:Array.from({length:40},(_,i)=>({name:'Produit '+i+' – désignation longue',quantity:1,unitPrice:2.5,total:2.5}))};const chunks=[];for await(const c of receiptPdf(order,payment))chunks.push(c);const bytes=Buffer.concat(chunks);assert.equal(bytes.subarray(0,4).toString(),'%PDF');assert.ok(bytes.length>3000);});
