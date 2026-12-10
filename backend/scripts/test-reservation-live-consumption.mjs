// Direct tests with synthetic data only. No DB credentials, external SMTP, or real orders.
import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createHmac } from 'node:crypto';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { io } from 'socket.io-client';
const require=createRequire(import.meta.url);
const {consumptionWindow,projectConsumption,consumptionForOrder}=require('../dist/tables/consumption-policy.js');
const {ConsumptionService}=require('../dist/tables/consumption.service.js');
const {reservationMail,sealMail,openMail}=require('../dist/email/reservation-mail.js');
const {EmailService}=require('../dist/email/email.service.js');
const {SocketService}=require('../dist/live/socket.service.js');
const {ServerNotificationsController}=require('../dist/notifications/notifications.controller.js');
const {NotificationsService}=require('../dist/notifications/notifications.service.js');
const {RolesGuard}=require('../dist/auth/roles.guard.js');
const {Reflector}=require('@nestjs/core');
const base=Date.parse('2026-12-09T07:00:00Z');
const booking={id:7,reference:'SC-TEST123456',clientId:null,email:'guest@example.test',visitorName:'<Test Guest>',startsAt:new Date(base),partySize:2,tableId:1};
const code='ABCD234567';
test('4 hours measured from served time, reminder and renewal; no fabricated old date',()=>{
 assert.deepEqual(consumptionWindow(new Date(base),base+3*3600000,4,30),{state:'ok',dueAt:new Date(base+14400000).toISOString()});
 assert.equal(consumptionWindow(new Date(base),base+3.5*3600000,4,30).state,'reminder');
 assert.equal(consumptionWindow(new Date(base),base+4*3600000,4,30).state,'expired');
 assert.equal(consumptionWindow(new Date(base+4*3600000),base+4*3600000,4,30).state,'ok');
 assert.equal(projectConsumption({tableId:1,tableNumber:5,occupation:base,lastServed:null},base),null);
});
test('guest consumption query cannot read the next occupation or a cancelled order',async()=>{
 const result=await consumptionForOrder({query:async(sql,args)=>{assert.deepEqual(args,[7]);assert.match(sql,/own\.occupancy_started_at=t\.occupied_since/);assert.match(sql,/own\.status<>'annulee'/);assert.match(sql,/o\.status IN \('servie','payee'\)/);assert.match(sql,/i\.quantity>0/);return [];}},7);
 assert.equal(result,null);
});
test('consumption scheduler deduplicates events and does not release occupied tables',async()=>{
 const events=new Map();const signals=[];const now=Date.now();const row={tableId:1,tableNumber:5,occupation:now-5*3600000,lastServed:now-4.5*3600000};const sqls=[];
 const repo={findOneBy:async({eventKey})=>events.get(eventKey),insert:async(e)=>{assert.ok(!events.has(e.eventKey));events.set(e.eventKey,e);}};
 const manager={getRepository:()=>repo,query:async(sql)=>{sqls.push(sql);if(sql.startsWith('SELECT id FROM cafe_tables'))return [{id:1}];if(sql.startsWith('SELECT t.id'))return [row];if(sql.startsWith('UPDATE notifications'))return {affectedRows:0};if(sql.startsWith('SELECT o.id'))return [{id:8,clientId:2},{id:9,clientId:null}];throw Error('unexpected SQL');}};
 const service=new ConsumptionService({query:async()=>[{id:1}],transaction:async(_mode,fn)=>fn(manager)},{notifyRooms:rooms=>signals.push(rooms)});
 await service.tick();await service.tick();assert.equal(events.size,3);assert.ok(signals[0].includes('guest:order:9'));assert.deepEqual(signals[1],[]);assert.ok(sqls.every(s=>!s.match(/UPDATE cafe_tables|DELETE FROM orders/i)));
 row.lastServed=Date.now();await service.tick();assert.equal(events.size,3);
});
test('HTML email includes private code only at creation and encrypted payload is authenticated',()=>{
 process.env.MAIL_OUTBOX_SECRET='test-only';const mail=reservationMail(booking,'en_attente',3,code);assert.match(mail.text,/Code privé : ABCD234567/);assert.ok(!mail.html.includes('<Test Guest>'));assert.ok(!reservationMail(booking,'confirmee',3,code).text.includes(code));
 const encoded=sealMail(JSON.stringify(mail));assert.ok(!encoded.includes(code));assert.deepEqual(JSON.parse(openMail(encoded)),mail);const bytes=Buffer.from(encoded,'base64');bytes[15]^=1;assert.throws(()=>openMail(bytes.toString('base64')));
});
test('disabled mail is queued without storing a private code',async()=>{
 process.env.SMTP_ENABLED='false';const saved=[];const svc=new EmailService({});await svc.enqueue({findOneBy:async()=>({tableNumber:3}),getRepository:()=>({insert:async(v)=>saved.push(v)})},booking,'en_attente',code);assert.equal(saved[0].encryptedPayload,null);assert.equal(saved[0].status,'disabled');assert.ok(!JSON.stringify(saved).includes(code));
});
test('mock SMTP failure is bounded, successful delivery clears encrypted data',async()=>{
 process.env.SMTP_ENABLED='false';process.env.MAIL_OUTBOX_SECRET='test-only';const row={id:7,recipient:'guest@example.test',payload:sealMail(JSON.stringify(reservationMail(booking,'en_attente',3,code))),attempts:0};let pending=[row];const updates=[],queries=[];
 const manager={query:async(sql)=>{queries.push(sql);return sql.startsWith('SELECT id, recipient')?pending.splice(0,1):[];}};
 const svc=new EmailService({manager:{transaction:async(_mode,fn)=>fn(manager)},query:async(sql,args)=>{queries.push(sql);updates.push(args);},update:async(id,value)=>updates.push({id,value})});
 svc.transporter={sendMail:async()=>{throw Error('synthetic SMTP failure')}};await svc.deliverBatch();assert.ok(queries.some(q=>q.includes('attempts<3')));assert.ok(queries.some(q=>q.includes('DATE_ADD(UTC_TIMESTAMP(3)')));
 pending=[{...row,attempts:1}];svc.transporter={sendMail:async(m)=>{assert.ok(m.text.includes(code));return {messageId:'test-message'};}};await svc.deliverBatch();assert.ok(updates.some(x=>x?.value?.encryptedPayload===null&&x.value.status==='sent'));
});
test('server notification API is guarded, filters to serveur only',async()=>{
 const guard=new RolesGuard(new Reflector());const ctx=role=>({getHandler:()=>ServerNotificationsController.prototype.list,getClass:()=>ServerNotificationsController,switchToHttp:()=>({getRequest:()=>({user:{role}})})});assert.equal(guard.canActivate(ctx('serveur')),true);assert.throws(()=>guard.canActivate(ctx('barista')));assert.throws(()=>guard.canActivate(ctx('client')));
 const service=new NotificationsService({query:async (sql,args)=>{assert.match(sql,/recipient_role=\?/);assert.deepEqual(args,[7,7,'serveur']);return sql.includes('COUNT(*)')?[{n:2}]:[];}});assert.deepEqual(await service.listFor(7,'serveur'),[]);assert.deepEqual(await service.countFor(7,'serveur'),{count:2});
});
test('real loopback Socket.IO accepts private reservation code, rejects public-only and isolates rooms',async()=>{
 process.env.JWT_SECRET='test-guest-secret';delete process.env.REDIS_URL;
 const reservations=[{reference:'SC-ABC1234567',clientId:null,guestClaimHash:createHmac('sha256',process.env.JWT_SECRET).update(code).digest('hex')},{reference:'SC-DEF1234567',clientId:null,guestClaimHash:createHmac('sha256',process.env.JWT_SECRET).update('BCDE345678').digest('hex')}];
 const server=createServer();const service=new SocketService({}, {getRepository:()=>({findOneBy:async({reference})=>reservations.find(r=>r.reference===reference)})},{});const sockets=[];
 try{service.attach(server,(_origin,cb)=>cb(null,true));server.listen(0,'127.0.0.1');await once(server,'listening');
 const connect=async(auth)=>{const s=io(`http://127.0.0.1:${server.address().port}`,{path:'/api/socket.io',transports:['websocket'],auth,reconnection:false,forceNew:true});sockets.push(s);await Promise.race([once(s,'connect'),once(s,'connect_error').then(([error])=>{throw error;})]);return s;};
 await assert.rejects(()=>connect({kind:'reservation',reference:reservations[0].reference}),/Session invalide/);await assert.rejects(()=>connect({kind:'reservation',reference:reservations[0].reference,code:'BCDE345678'}),/Session invalide/);
 const first=await connect({kind:'reservation',reference:reservations[0].reference,code});const second=await connect({kind:'reservation',reference:reservations[1].reference,code:'BCDE345678'});const seen=[];second.onAny(e=>seen.push(e));const event=once(first,'reservation.accepted');await service.publish('reservation.accepted',{reference:reservations[0].reference,clientId:null});assert.deepEqual(await Promise.race([event,new Promise((_,reject)=>setTimeout(()=>reject(Error('timeout')),1500))]),[]);await new Promise(r=>setTimeout(r,100));assert.deepEqual(seen,[]);
 }finally{sockets.forEach(s=>s.disconnect());await service.onApplicationShutdown();if(server.listening)await new Promise(r=>server.close(r));}
});
