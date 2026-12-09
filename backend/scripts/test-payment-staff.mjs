// No MySQL, SMTP, AWS or Redis: direct backend checks against compiled code.
// Run after npm run build (or tsc -p tsconfig.build.json).
import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
const require=createRequire(import.meta.url);
const { plainToInstance }=require('class-transformer');
const { validate }=require('class-validator');
const { Reflector }=require('@nestjs/core');
const { RolesGuard }=require('../dist/auth/roles.guard.js');
const { CreateTeamUserDto }=require('../dist/users/dto/create-team-user.dto.js');
const { UsersService }=require('../dist/users/users.service.js');
const { UsersController }=require('../dist/users/users.controller.js');
const { OrdersController }=require('../dist/orders/orders.controller.js');
const { OrdersService }=require('../dist/orders/orders.service.js');
const { TpePaymentsController }=require('../dist/orders/tpe-payments.controller.js');
const { OrderEntity }=require('../dist/orders/order.entity.js');
const { TpePaymentEntity }=require('../dist/orders/tpe-payment.entity.js');
const { PaymentRecordEntity }=require('../dist/orders/payment-record.entity.js');
const { paymentTipCents }=require('../dist/orders/payment-money.js');
const { mutationEvent }=require('../dist/live/socket-events.js');
const { receiptPdf }=require('../dist/orders/receipt-pdf.js');
const bcrypt=require('bcryptjs');
const roleGuard=new RolesGuard(new Reflector());
function guard(controller, method, role) {return roleGuard.canActivate({getHandler:()=>controller.prototype[method],getClass:()=>controller,switchToHttp:()=>({getRequest:()=>({user:{role}})})});}
test('backend money rejects negative, fraction, overflow, excessive tip',()=>{
  assert.equal(paymentTipCents(0,2500),0); assert.equal(paymentTipCents(2.25,2500),225);
  for (const tip of [-1,1.234,NaN,Infinity,26,1000000]) assert.throws(()=>paymentTipCents(tip,2500),/Pourboire invalide/);
});
test('manager creation DTO restricts staff role; individual barista accepted',async()=>{
  const body={email:'barista@example.test',name:'Test Barista',password:'TestPassword123!'};
  for (const role of ['admin','gerant','client']) assert.ok((await validate(plainToInstance(CreateTeamUserDto,{...body,role}))).length);
  assert.equal((await validate(plainToInstance(CreateTeamUserDto,{...body,role:'barista'}))).length,0);
  assert.equal((await validate(plainToInstance(CreateTeamUserDto,body))).length,0);
});
test('manager creates an independently hashed barista account; duplicate rejected',async()=>{
  let saved;const repo={findOneBy:async({email})=>saved?.email===email?saved:null,create:data=>data,save:async data=>(saved={...data,id:9,createdAt:new Date()})};
  const service=new UsersService(repo);const controller=new UsersController(service);
  const dto={name:'Test Barista',email:'barista@example.test',password:'TestPassword123!',role:'barista'};
  const profile=await controller.create(dto);assert.equal(profile.role,'barista');assert.equal(profile.id,9);assert.equal(profile.passwordHash,undefined);assert.ok(await bcrypt.compare(dto.password,saved.passwordHash));
  await assert.rejects(()=>controller.create(dto),/déjà utilisé/);
});
test('actual RBAC metadata rejects financial/manager APIs for barista and kitchen for serveur',()=>{
  assert.equal(guard(OrdersController,'kitchen','barista'),true);assert.throws(()=>guard(OrdersController,'kitchen','serveur'));
  for(const method of ['requestPayment','listPending','listForOrder','confirmPayment','failPayment'])assert.throws(()=>guard(TpePaymentsController,method,'barista'));
  for(const method of ['recordPayment','refund','download','revenue','performance','findAll'])assert.throws(()=>guard(OrdersController,method,'barista'));
  assert.throws(()=>guard(UsersController,'create','barista'));assert.equal(guard(UsersController,'create','gerant'),true);
  assert.throws(()=>guard(TpePaymentsController,'confirmPayment','client'));
});
test('status transitions separate server from kitchen; barista response excludes financial values',async()=>{
  const calls=[];const c=new OrdersController({updateStatus:async(id,status)=>{calls.push(status);return {id,status,clientId:2,total:25,paymentStatus:'non_paye'};}},{});
  assert.throws(()=>c.updateStatus(1,{status:'acceptee'},{user:{role:'serveur'}}));assert.throws(()=>c.updateStatus(1,{status:'servie'},{user:{role:'barista'}}));
  const result=await c.updateStatus(1,{status:'prete'},{user:{role:'barista'}});assert.equal(result.total,undefined);assert.deepEqual(calls,['prete']);
  await c.updateStatus(1,{status:'servie'},{user:{role:'serveur'}});assert.deepEqual(calls,['prete','servie']);
});
function fixture({clientId=4,paid=5}={}) {
  const order={id:1,tableId:8,status:'servie',paymentStatus:'partiel',clientId,total:25};let pending=null;let writes=0;
  const mgr={findOne:async(entity,opts)=>{if(entity===OrderEntity){assert.equal(opts.lock.mode,'pessimistic_write');if(typeof opts.where.clientId==='number'&&opts.where.clientId!==order.clientId)return null;if(opts.where.clientId?._type==='isNull'&&order.clientId!==null)return null;return order;}if(entity===TpePaymentEntity)return pending?.status==='PENDING'?pending:null;throw Error('unexpected query');},query:async()=>[{paid}],insert:async()=>{},create:(_entity,data)=>data,save:async(_entity,data)=>{writes++;pending={...data,id:1};return pending;}};
  const db={transaction:async fn=>fn(mgr)};const controller=new TpePaymentsController(db,{verifyGuestOrder:async(name,code)=>{if(name!=='Guest Test'||code!=='ABCD234567')throw Error('Nom ou code incorrect');return order;}});
  return {controller,order,get writes(){return writes;}};
}
test('client request recomputes remaining balance, rejects other owner, replays without new insert',async()=>{
  const f=fixture();const dto={orderId:1,method:'CARD_TPE',tip:2};
  await assert.rejects(()=>f.controller.requestPayment(dto,{user:{id:9,role:'client'}}));
  const result=await f.controller.requestPayment(dto,{user:{id:4,role:'client'}});assert.equal(result.initialAmount,20);assert.equal(result.totalAmount,22);assert.equal(f.writes,1);
  const replay=await f.controller.requestPayment(dto,{user:{id:4,role:'client'}});assert.equal(replay.replayed,true);assert.equal(f.writes,1);
});
test('guest cash request validates private code, cannot self-confirm or expose internal IDs',async()=>{
  const f=fixture({clientId:null,paid:0});const req={ip:'test-guest-direct',socket:{}};
  const dto={guestName:'Guest Test',trackingToken:'ABCD234567',method:'CASH',tip:2.25};
  await assert.rejects(()=>f.controller.requestGuest({...dto,guestName:'Wrong Name'},req));assert.equal(f.writes,0);
  await assert.rejects(()=>f.controller.requestGuest(dto,{...req,user:{role:'barista',id:2}}));
  const result=await f.controller.requestGuest(dto,req);assert.equal(result.totalAmount,27.25);assert.equal(result.orderId,undefined);assert.equal(result.id,undefined);assert.equal(f.writes,1);
  assert.equal(mutationEvent('POST','/api/payments/guest/request'),'payment.requested');
  assert.equal(mutationEvent('POST','/api/orders/guest/track'),undefined);
});
test('actual guest verification checks hash and matching name',async()=>{
  const hash=createHash('sha256').update('ABCD234567').digest('hex');
  const row={id:1,guestName:'Guest Test',guestTrackingHash:hash};
  const qb={addSelect:()=>qb,where:(_sql,args)=>{assert.equal(args.hash,hash);return qb;},andWhere:sql=>{assert.match(sql,/clientId IS NULL/);return qb;},getOne:async()=>row};
  const service=new OrdersService({createQueryBuilder:()=>qb},{},{},{},{});
  assert.equal((await service.verifyGuestOrder('Guest Test','ABCD234567')).id,1);
  await assert.rejects(()=>service.verifyGuestOrder('Wrong Name','ABCD234567'),/Nom ou code incorrect/);
});
test('cash recording keeps gratuity separate, credits only order total, idempotent retry',async()=>{
  const order={id:1,total:25,clientId:4,status:'servie',paymentStatus:'non_paye'};const receipts=[];let credits=0;
  const manager={findOne:async(entity,options)=>entity===OrderEntity?order:receipts.find(r=>r.requestKey===options.where.requestKey),query:async sql=>sql.includes('tpe_payment_requests')?[]:[{total:receipts.reduce((s,r)=>s+r.amount,0),net:receipts.reduce((s,r)=>s+r.amount,0)}],create:(_entity,x)=>x,save:async(entity,data)=>{if(entity===PaymentRecordEntity){const rec={...data,id:1};receipts.push(rec);return rec;}return data??entity;},insert:async()=>{}};
  const service=new OrdersService({}, {}, {transaction:fn=>fn(manager)}, {creditForPaidOrder:async(_m,o)=>{credits++;assert.equal(o.total,25);}},{});
  const result=await service.recordPayment(1,7,'especes',25,'fake-test-key',3);assert.equal(result.remaining,0);assert.equal(receipts[0].amount,25);assert.equal(receipts[0].tip,3);assert.equal(credits,1);
  const replay=await service.recordPayment(1,7,'especes',25,'fake-test-key',3);assert.equal(replay.replayed,true);assert.equal(receipts.length,1);assert.equal(credits,1);
});
test('real PDF generation returns a PDF stream for a payment with tip',async()=>{
  const payment={id:1,kind:'payment',amount:25,tip:3,method:'especes',tpeReference:null,createdAt:new Date('2026-12-08T11:00:00Z')};
  const pdf=receiptPdf({reference:'TEST',tableNumber:1,total:25,items:[{name:'Cafe',quantity:1,unitPrice:25,total:25}]},payment);
  const chunks=[];for await(const chunk of pdf)chunks.push(chunk);const bytes=Buffer.concat(chunks);assert.equal(bytes.subarray(0,4).toString(),'%PDF');assert.ok(bytes.length>1000);
});
test('real Socket.IO loopback separates staff roles; payment events stay out of kitchen',async()=>{
  const { createServer }=await import('node:http');const {once}=await import('node:events');const {io}=await import('socket.io-client');
  const {SocketService}=require('../dist/live/socket.service.js');
  const users={1:{id:1,role:'barista',email:'barista@example.test',active:true},2:{id:2,role:'serveur',email:'server@example.test',active:true},3:{id:3,role:'gerant',email:'manager@example.test',active:true}};
  const jwt={verify:token=>({sub:Number(token),email:users[token].email,role:users[token].role,exp:Math.floor(Date.now()/1000)+60})};
  const db={query:async()=>[],getRepository:()=>({findOneBy:async({id})=>users[id]})};
  const service=new SocketService(jwt,db,{isVerified:async()=>true});const server=createServer();const clients=[];const events={1:[],2:[],3:[]};
  // Test uses explicit origins and a private ephemeral port, no external service.
  const previous=process.env.REDIS_URL;delete process.env.REDIS_URL;
  try {
    service.attach(server,(_origin,cb)=>cb(null,true));server.listen(0,'127.0.0.1');await once(server,'listening');
    for(const id of [1,2,3]){const socket=io(`http://127.0.0.1:${server.address().port}`,{path:'/api/socket.io',transports:['websocket'],extraHeaders:{Cookie:`smartcafe_token=${id}`},reconnection:false,forceNew:true});clients.push(socket);socket.onAny(event=>events[id].push(event));await Promise.race([once(socket,'connect'),once(socket,'connect_error').then(([e])=>{throw e;})]);}
    await service.publish('payment.requested',{});await service.publish('order.ready',{});await service.publish('reservation.created',{});
    await new Promise(resolve=>setTimeout(resolve,150));
    assert.ok(events[1].includes('order.ready'));assert.ok(events[2].includes('order.ready'));assert.ok(events[3].includes('order.ready'));
    assert.ok(!events[1].includes('payment.requested'));assert.ok(!events[1].includes('reservation.created'));assert.ok(events[2].includes('payment.requested'));assert.ok(events[3].includes('reservation.created'));
  } finally {clients.forEach(socket=>socket.disconnect());await service.onApplicationShutdown();if(server.listening)await new Promise(resolve=>server.close(resolve));if(previous!==undefined)process.env.REDIS_URL=previous;}
});

test('kitchen projection returns names and actual table numbers without contact or financial data in two queries',async()=>{
  let queryCount=0; const now=new Date();
  const service=new OrdersService({}, {findBy:async()=>{queryCount++;return [{orderId:1,productName:'Café',productId:'p1',quantity:2,unitPrice:10},{orderId:2,productName:'Thé',productId:'p2',quantity:1}];}}, {query:async sql=>{queryCount++;assert.match(sql,/LEFT JOIN users u ON u.id = o.client_id/);assert.match(sql,/COALESCE\(NULLIF\(TRIM\(u.name\)/);assert.match(sql,/t.table_number AS tableNumber/);assert.match(sql,/o.status IN \('en_attente','acceptee','en_preparation','prete'\)/);return [{id:1,reference:'CMD-1',tableId:99,tableNumber:6,customerName:'Client Test',status:'prete',createdAt:now,email:'hidden@example.test',total:10},{id:2,reference:'CMD-2',tableId:99,tableNumber:6,customerName:'Guest Test',status:'acceptee',createdAt:now},{id:3,reference:'CMD-3',tableId:99,tableNumber:6,customerName:'Client anonyme',status:'en_attente',createdAt:now}];}}, {}, {});
  const rows=await service.kitchen();assert.equal(queryCount,2);assert.deepEqual(rows.map(r=>r.customerName),['Client Test','Guest Test','Client anonyme']);assert.equal(rows[0].tableNumber,6);assert.equal(rows[0].email,undefined);assert.equal(rows[0].total,undefined);assert.deepEqual(rows[0].items,[{productName:'Café',quantity:2,productId:'p1'}]);assert.deepEqual(rows[2].items,[]);
});
