import {createRequire} from 'node:module';
import test from 'node:test';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url);
const {NotificationsService}=require('../dist/notifications/notifications.service.js');
const {archiveOrders,staffHistory,staffPayments}=require('../dist/orders/staff-history.js');
const {cashTender}=require('../dist/orders/payment-money.js');
const {orderMail}=require('../dist/email/order-mail.js');
const {EmailService}=require('../dist/email/email.service.js');
const {openMail}=require('../dist/email/reservation-mail.js');
const {GuestSessionController}=require('../dist/auth/guest-session.controller.js');

test('notification state isolates employee, role and recipient; deletion does not touch business table',async()=>{
 const queries=[],signals=[];const svc=new NotificationsService({query:async(sql,args)=>{queries.push({sql,args});return sql.includes('COUNT(*)')?[{n:4}]:sql.startsWith('INSERT')?{affectedRows:1}:[];}},{notifyRooms:(rooms,event)=>signals.push({rooms,event})});
 await svc.changeFor(7,'serveur','delete',11);await svc.changeFor(8,'serveur','read');await svc.changeFor(7,'serveur','delete-read');await svc.listFor(8,'serveur');assert.deepEqual(await svc.countFor(9,'client'),{count:4});
 assert.deepEqual(queries[0].args,[7,7,7,'serveur',11]);assert.deepEqual(queries[1].args,[8,8,8,'serveur']);assert.match(queries[2].sql,/IS NOT NULL/);assert.match(queries[3].sql,/s.deleted_at IS NULL/);assert.deepEqual(queries[4].args,[9,9]);assert(queries.slice(0,3).every(q=>q.sql.startsWith('INSERT INTO notification_user_state')));assert.deepEqual(signals[0].rooms,['user:7']);
});
test('archive locks requested order, rejects ineligible service order, never deletes sales',async()=>{
 const calls=[];let eligible=false;const m={query:async(sql,args)=>{calls.push({sql,args});if(sql.startsWith('SELECT id FROM orders'))return [{id:5}];if(sql.startsWith('SELECT o.id'))return eligible?[{id:5}]:[];return {affectedRows:1};}};const db={transaction:async(_,fn)=>fn(m),query:m.query};
 await assert.rejects(()=>archiveOrders(db,8,'serveur',5),/encore active/);assert.equal(calls.length,2);assert.match(calls[1].sql,/payment_status/);assert.match(calls[1].sql,/tpe_payment_requests/);eligible=true;await archiveOrders(db,8,'serveur',5);assert.match(calls.at(-1).sql,/INSERT INTO order_staff_archive/);assert.deepEqual(calls.at(-1).args,[8,'serveur',5]);await archiveOrders(db,9,'barista');assert.match(calls.at(-1).sql,/servie','payee','annulee/);await archiveOrders(db,8,'serveur',5,true);assert.match(calls.at(-1).sql,/DELETE FROM order_staff_archive/);await staffHistory(db,8,'serveur');assert.deepEqual(calls.at(-1).args,[8,'serveur']);
});
test('cash tender: 25 + 3 from 50 yields 22 change, rejects invalid/card tender',()=>{assert.deepEqual(cashTender('especes',50,2500,300),{cashReceived:50,cashChange:22});assert.deepEqual(cashTender('especes',undefined,2500,300),{cashReceived:null,cashChange:null});assert.throws(()=>cashTender('especes',27,2500,300));assert.throws(()=>cashTender('carte_sur_place',28,2500,300));});
test('staff payment query always scopes server to authenticated actor, manager can filter, refunds and tips remain separate',async()=>{
 const calls=[];const db={query:async(sql,args)=>{calls.push({sql,args});return sql.startsWith('SELECT COUNT(DISTINCT')?[{orders:1}]:[];}};
 const r=await staffPayments(db,7,'serveur','2026-12-08','2026-12-08',99,'especes');assert.equal(r.overallOrders,1);assert(calls.every(c=>c.args[2]===7));assert.match(calls[0].sql,/p.kind='refund'/);assert.match(calls[0].sql,/p.tip/);assert.match(calls[0].sql,/COUNT\(DISTINCT/);await staffPayments(db,1,'gerant','2026-12-08','2026-12-08',99);assert.equal(calls.at(-1).args[2],99);await assert.rejects(()=>staffPayments(db,1,'gerant','2026-02-30','2026-03-01'),/Date invalide/);
});
test('mail contains actual tracking proof in text, never in URL, escapes HTML and uses encrypted queue',async()=>{
 const prev={...process.env};try{process.env.SMTP_ENABLED='true';process.env.SMTP_HOST='smtp.example.test';process.env.SMTP_PORT='587';process.env.SMTP_FROM='test@example.test';process.env.SMTP_USER='';process.env.MAIL_OUTBOX_SECRET='unit-test-key';process.env.PUBLIC_APP_URL='https://cafe.example.test';
 const order={id:42,reference:'CMD-42',guestName:'<Farid>',createdAt:new Date('2026-12-08T20:00:00Z'),total:13.5};const items=[{productName:'Café <test>',quantity:1,lineTotal:13.5}];const code='ABCD234567';const mail=orderMail(order,6,items,code);assert.match(mail.text,/Code privé de suivi : ABCD234567/);assert.match(mail.html,/&lt;Farid&gt;/);assert(!mail.html.includes('href="https://cafe.example.test/suivi?'));assert(mail.html.includes('href="https://cafe.example.test/suivi"'));assert(!orderMail({...order,guestName:null},6,items,undefined,'Client Test').text.includes('Code privé'));
 const rows=[];const service=new EmailService({});await service.enqueueOrder({query:async()=>[{nowUtc:'2026-12-08'}],getRepository:()=>({insert:async row=>rows.push(row)})},order,'guest@example.test',6,items,code);assert.equal(rows[0].reservationId,null);assert.equal(rows[0].orderId,42);assert.equal(rows[0].status,'pending');assert(!rows[0].encryptedPayload.includes(code));assert.equal(JSON.parse(openMail(rows[0].encryptedPayload)).text,mail.text);
 }finally{process.env=prev;}
});
test('guest state rejects foreign note scope even when own private order verified',async()=>{
 const res={setHeader(){}};const req={ip:'test-staff-history',cookies:{}};const calls=[];const manager={query:async(sql,args)=>{calls.push({sql,args});if(sql.startsWith('SELECT read_at'))return [{readAt:null,deletedAt:'2026-12-08'}];if(sql.startsWith('SELECT 1'))return [{n:1}];return {affectedRows:1};}};const db={transaction:async fn=>fn(manager)};const ctrl=new GuestSessionController(db,{}, {verifyGuestOrder:async()=>({reference:'CMD-42'})});
 await assert.rejects(()=>ctrl.notificationState({action:'delete',ids:['order:CMD-43:prete:non_paye'],order:{guestName:'Test',trackingToken:'ABCD234567'}},req,res),/inaccessible/);assert.equal(calls.length,0);
 const r=await ctrl.notificationState({action:'delete',ids:['order:CMD-42:prete:non_paye'],order:{guestName:'Test',trackingToken:'ABCD234567'}},req,res);assert.equal(r[0].deletedAt,'2026-12-08');assert.match(calls[1].sql,/INSERT INTO guest_notification_state/);assert(calls[1].args.every(v=>/^[a-f0-9]{64}$/.test(v)));
});
