import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
require('reflect-metadata');
const {ComplaintsController}=require('../dist/complaints/complaints.controller.js');
const {OrdersController}=require('../dist/orders/orders.controller.js');
const {OrdersService}=require('../dist/orders/orders.service.js');
const {mutationEvent}=require('../dist/live/socket-events.js');
const credentials={guestName:'Guest Test',trackingToken:'ABCD234567'};
const request={ip:'local-test-guest-order'};
const testOrder={id:7,clientId:null};
function mockVerification(){return {verifyGuestOrder:async(name,code)=>{assert.equal(name,credentials.guestName);if(code!==credentials.trackingToken)throw new Error('Nom ou code incorrect');return testOrder;}};}
test('guest complaint creation verifies private code before any database write, and locks the owned order',async()=>{
 const calls=[];const manager={query:async(sql,params)=>{calls.push({sql,params});if(sql.startsWith('SELECT id FROM orders'))return [{id:7}];if(sql.startsWith('SELECT id,status FROM complaints'))return [];if(sql.startsWith('SELECT COUNT(*) n FROM complaints'))return [{n:0}];if(sql.startsWith('INSERT INTO complaints'))return {insertId:4};throw Error('unexpected SQL');},insert:async(_,row)=>calls.push(row)};
 const ctrl=new ComplaintsController({transaction:async fn=>fn(manager)},{},mockVerification());
 await assert.rejects(()=>ctrl.guestOrder({...credentials,trackingToken:'BAD',subject:'Service',description:'Test de service'},request),/incorrect/);assert.equal(calls.length,0);
 const result=await ctrl.guestOrder({...credentials,subject:'Service',description:'Test de service'},request);assert.equal(result.id,4);assert.match(calls[0].sql,/client_id IS NULL FOR UPDATE/);assert.deepEqual(calls.find(c=>c.sql?.startsWith('INSERT INTO complaints')).params,[null,null,7,'Service','Test de service',null]);
});
test('guest complaint history is scoped to the verified order and batches only its reply IDs',async()=>{
 const calls=[];const db={query:async(sql,params)=>{calls.push({sql,params});if(sql.includes('FROM complaints WHERE'))return [{id:4,subject:'Service',response:'Réponse'}];if(sql.includes('FROM complaint_replies'))return [{id:11,complaintId:4,response:'Réponse',createdAt:'2026-12-08'}];throw Error('unexpected SQL');}};
 const ctrl=new ComplaintsController(db,{},mockVerification());const result=await ctrl.guestOrderHistory(credentials,request);assert.match(calls[0].sql,/client_id IS NULL AND order_id=\?/);assert.deepEqual(calls[0].params,[7]);assert.deepEqual(calls[1].params,[4]);assert.equal(result[0].replies[0].id,11);
 await assert.rejects(()=>ctrl.guestOrderHistory({...credentials,trackingToken:'BAD'},request),/incorrect/);assert.equal(calls.length,2);
});
test('guest receipt list requires private verification, returns no internal order ID, and rejects another payment ID',async()=>{
 let reads=0;const svc={...mockVerification(),getReceipt:async(id,actor,role)=>{reads++;assert.equal(id,7);assert.equal(actor,0);assert.equal(role,'guest');return {payments:[{id:2,kind:'payment',amount:10,tip:1,createdAt:'2026-12-08',tpeReference:'hidden',method:'especes',recordedByName:'Serveur Test'},{id:3,kind:'refund'}]};}};
 const ctrl=new OrdersController(svc,{});await assert.rejects(()=>ctrl.guestReceipts({...credentials,trackingToken:'BAD'},request),/incorrect/);assert.equal(reads,0);
 assert.deepEqual(await ctrl.guestReceipts(credentials,request),[{id:2,amount:10,tip:1,createdAt:'2026-12-08',method:'especes',recordedByName:'Serveur Test'}]);await assert.rejects(()=>ctrl.guestReceiptPdf({...credentials,paymentId:999},request),/Reçu introuvable/);await assert.rejects(()=>ctrl.guestReceiptPdf({...credentials,paymentId:3},request),/Reçu introuvable/);
});
test('receipt service rejects guest access after order belongs to a registered client',async()=>{
 const svc=Object.create(OrdersService.prototype);svc.orders={findOneBy:async()=>({id:7,clientId:11})};await assert.rejects(()=>svc.getReceipt(7,0,'guest'),/Justificatif introuvable/);
});
test('only guest complaint mutations trigger a live event; read endpoints do not cause loops',()=>{
 assert.equal(mutationEvent('POST','/api/complaints/guest/order'),'complaint.created');assert.equal(mutationEvent('POST','/api/complaints/guest/order/history'),undefined);assert.equal(mutationEvent('POST','/api/orders/guest/receipts'),undefined);assert.equal(mutationEvent('POST','/api/orders/guest/receipt/pdf'),undefined);
});
test('complaints shared quota rejects a fourth complaint, duplicate replays without insertion',async()=>{
 let duplicate=false,writes=0;const manager={query:async(sql)=>{if(sql.startsWith('SELECT id FROM orders'))return [{id:7}];if(sql.startsWith('SELECT id,status FROM complaints'))return duplicate?[{id:8,status:'OPEN'}]:[];if(sql.startsWith('SELECT COUNT(*) n FROM complaints'))return [{n:3}];throw Error('unexpected write '+sql);},insert:async()=>writes++};
 const ctrl=new ComplaintsController({transaction:async fn=>fn(manager)},{},mockVerification());const dto={...credentials,subject:'Service',description:'Test limite'};await assert.rejects(()=>ctrl.guestOrder(dto,{ip:'test-quota'}),e=>e.getStatus()===429);duplicate=true;assert.equal((await ctrl.guestOrder(dto,{ip:'test-quota'})).replayed,true);assert.equal(writes,0);
});
test('customer reply checks ownership and refuses closed complaints',async()=>{let row={id:8,client_id:9,status:'OPEN'};const manager={query:async(sql)=>{if(sql.startsWith('SELECT c.*'))return [row];throw Error('unexpected SQL');}};const ctrl=new ComplaintsController({transaction:async fn=>fn(manager)},{},mockVerification());await assert.rejects(()=>ctrl.clientReply(8,{response:'Test'},{user:{id:10}}),e=>e.getStatus()===404);row={...row,status:'RESOLVED'};await assert.rejects(()=>ctrl.clientReply(8,{response:'Test'},{user:{id:9}}),e=>e.getStatus()===409);});
test('verified table email sets HttpOnly cookie, not response token; invalid proof fails',async()=>{let valid=false;let stored;const tableAccess={verify:async()=>{if(!valid)throw new (require('@nestjs/common').ForbiddenException)('invalid');return {tableId:7,token:'ABCDEFGH23456789'};}};const ctrl=new OrdersController({}, {},undefined,undefined,undefined,tableAccess);const res={setHeader(){},cookie(name,value,options){stored={name,value,options}}};const dto={tableId:7,email:'guest@example.test',code:'123456'};await assert.rejects(()=>ctrl.verifyTableEmail(dto,{ip:'pair-test'},res),e=>e.getStatus()===403);valid=true;assert.deepEqual(await ctrl.verifyTableEmail(dto,{ip:'pair-test'},res),{tableId:7});assert.equal(stored.options.httpOnly,true);assert.equal(stored.options.sameSite,'lax');});
