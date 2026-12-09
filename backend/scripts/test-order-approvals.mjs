import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {randomUUID} from 'node:crypto';
const require=createRequire(import.meta.url);require('reflect-metadata');
const {approvalReason,validateOrderLines,orderLimits,hashSecret}=require('../dist/orders/order-protection.js');
const {outstandingCents,approvalView}=require('../dist/orders/order-approval.js');
const {OrdersService}=require('../dist/orders/orders.service.js');
const {OrdersController}=require('../dist/orders/orders.controller.js');
const {OrderEntity}=require('../dist/orders/order.entity.js');
const {OrderItemEntity}=require('../dist/orders/order-item.entity.js');
const {NotificationEntity}=require('../dist/notifications/notification.entity.js');
const {ROLES_KEY}=require('../dist/auth/roles.decorator.js');
process.env.JWT_SECRET='isolated-unit-test-secret';
for(const [k,v] of Object.entries({ORDER_MAX_ITEM_QUANTITY:5,ORDER_MAX_TOTAL_QUANTITY:10,ORDER_MAX_DISTINCT_PRODUCTS:10,ORDER_MAX_TOTAL_TND:80,ORDER_MAX_PENDING_PER_TABLE_SESSION:2,ORDER_RATE_LIMIT_PER_MINUTE:2,ORDER_RATE_LIMIT_PER_10_MINUTES:5,ORDER_PUBLIC_HARD_LIMIT_TND:200,ORDER_STAFF_HARD_LIMIT_TND:500}))process.env[k]=String(v);
const code='ABCDEFGH23456789';const qty=new Map([['coffee',1]]);
test('20 DT, exactly 80 DT and partial payments: only >80 requires approval; >200 rejected',()=>{
 assert.equal(approvalReason(qty,0,2000),'');assert.equal(approvalReason(qty,6000,2000),'');assert.match(approvalReason(qty,6100,2000),/Plafond/);assert.match(approvalReason(qty,19900,100),/Plafond/);assert.throws(()=>approvalReason(qty,19900,101));assert.match(approvalReason(qty,20000,10000,true),/Plafond/);assert.throws(()=>approvalReason(qty,50000,100,true));
});
test('normal caps 5/10/10; exceptional caps 20/40/15 cannot be bypassed by duplicate lines',()=>{
 assert.equal(orderLimits().total,10);assert.match(approvalReason(new Map([['coffee',6]]),0,1200),/Quantité/);assert.match(approvalReason(new Map([['coffee',5],['tea',5],['cake',1]]),0,1100),/Quantité/);assert.throws(()=>validateOrderLines({items:[{productId:'coffee',quantity:11},{productId:'coffee',quantity:10}]},true));assert.throws(()=>validateOrderLines({items:[{productId:'coffee',quantity:10000}]},true));
});
test('balance query excludes tips and terminal financial states, respects the occupation marker and paid amounts',async()=>{
 let args;const balance=await outstandingCents({query:async(sql,p)=>{args=p;assert.match(sql,/p\.amount/);assert.doesNotMatch(sql,/p\.tip/);assert.match(sql,/o\.occupancy_started_at=\?/);assert.match(sql,/annulee/);assert.match(sql,/payment_status NOT IN \('paye','rembourse'\)/);return [{balance:'61.00'}];}},7,new Date(0));assert.equal(balance,6100);assert.equal(args[0],7);
});
function fixture({balance=61,price=20,stock=20,rates=0,queued=0,pending=0}={}){
 const calls=[],notes=[],approvals=[],orders=[],submissions=[];let stockNow=stock;let timeExpired=false;const occupation=new Date('2026-12-08T10:00:00Z');const table={id:3,status:'occupee',archived:0,cleanliness:'propre',occupied_since:occupation,table_number:9};
 const rowCopy=r=>({...r,is_expired:timeExpired?1:0,table_number:9});
 const manager={query:async(sql,p=[])=>{calls.push(sql);
  if(sql.includes('FROM cafe_tables WHERE id = ? FOR UPDATE'))return [table];
  if(sql.includes('FROM cafe_tables WHERE id=? FOR UPDATE'))return [table];
  if(sql.includes('FROM table_email_access'))return [{token_hash:hashSecret(code)}];
  if(sql.includes('FROM order_submissions WHERE request_key'))return submissions.filter(x=>x.request_key===p[0]);
  if(sql.startsWith('SELECT a.*,')&&sql.includes('FROM order_approvals a WHERE a.request_key'))return approvals.filter(x=>x.request_key===p[0]).map(rowCopy);
  if(sql.includes('FROM order_approvals a WHERE a.id='))return approvals.filter(x=>x.id===p[0]).map(rowCopy);
  if(sql.includes('FROM order_approvals a JOIN cafe_tables'))return approvals.filter(x=>x.id===p[0]).map(rowCopy);
  if(sql.includes('COUNT(*) n FROM orders'))return [{n:pending}];
  if(sql.includes('COUNT(*) n,COALESCE(SUM(amount)')){const active=approvals.filter(x=>(x.status==='pending'||(x.status==='approved'&&!x.order_id))&&x.id!==p[2]&&!timeExpired);return [{n:active.length+queued,amount:active.reduce((a,b)=>a+b.amount,0)}];}
  if(sql.includes('COUNT(*) AS ten'))return [{ten:rates,minute:rates}];
  if(sql.includes('AS balance FROM orders'))return [{balance}];
  if(sql.startsWith('INSERT INTO order_approvals')){const [request_key,scope_hash,request_hash,table_id,occupation_started_at,access_hash,client_id,staff_id,customer_name,guest_name,items_json,preview_json,amount,balance,reason]=p;approvals.push({id:1,request_key,scope_hash,request_hash,table_id,occupation_started_at,access_hash,client_id,staff_id,customer_name,guest_name,items_json,preview_json,amount,balance,reason,status:'pending',created_at:new Date(),expires_at:new Date(Date.now()+600000),decided_at:null,decided_by:null,decision_reason:null,order_id:null});return {insertId:1};}
  if(sql.startsWith('UPDATE cafe_tables'))return {affectedRows:1};
  if(sql.startsWith('SELECT occupied_since AS started'))return [{started:occupation}];
  if(sql.startsWith('UPDATE products')){stockNow=p[1];return {affectedRows:1};}
  if(sql.startsWith('INSERT INTO order_submissions')){submissions.push({request_key:p[0],scope_hash:p[1],request_hash:p[2],order_id:p[6]});return {affectedRows:1};}
  if(sql.startsWith("UPDATE order_approvals SET status='approved'")){Object.assign(approvals[0],{status:'approved',decided_by:p[0],decided_at:new Date()});return {affectedRows:1};}
  if(sql.startsWith('UPDATE order_approvals SET code_hash=?')){Object.assign(approvals[0],{code_hash:p[0],code_expired:0,code_attempts:approvals[0].code_attempts??0,code_issues:(approvals[0].code_issues??0)+1});return {affectedRows:1};}
  if(sql.startsWith('UPDATE order_approvals SET code_attempts=')){approvals[0].code_attempts=(approvals[0].code_attempts??0)+1;return {affectedRows:1};}
  if(sql.startsWith('UPDATE order_approvals SET order_id=')){Object.assign(approvals[0],{order_id:p[0],code_hash:null});return {affectedRows:1};}
  if(sql.startsWith('UPDATE order_approvals SET status=?')){Object.assign(approvals[0],{status:p[0],decided_by:p[1],decision_reason:p[2],decided_at:new Date()});return {affectedRows:1};}
  if(sql.startsWith('UPDATE notifications'))return {affectedRows:1};
  if(sql.includes('SELECT status,occupied_since'))return [table];
  if(sql.startsWith('SELECT name FROM users'))return [{name:'Test Client'}];
  if(sql.startsWith('SELECT id FROM users'))return [{id:4}];
  throw Error('SQL non simulé : '+sql);
 },getRepository:()=>({createQueryBuilder:()=>({where(){return this;},orderBy(){return this;},setLock(){return this;},getMany:async()=>[{id:'coffee',name:'Café',price,stockQuantity:stockNow,category:'cafes',available:true,archived:false,costPrice:2}]})}),create:(_e,row)=>({...row}),save:async(e,row)=>{if(e===OrderEntity){if(!row.id){row.id=19;row.createdAt=new Date();orders.push(row);}return row;}if(e===NotificationEntity)notes.push(row);return row;},insert:async(e,row)=>{if(e===NotificationEntity)notes.push(row);return {identifiers:[]};},findOneBy:async(_e,where)=>orders.find(o=>o.id===where.id),findBy:async()=>[{productId:'coffee',quantity:1}]};
 const runner=()=>({manager,connect:async()=>{},startTransaction:async()=>{},commitTransaction:async()=>calls.push('COMMIT'),rollbackTransaction:async()=>calls.push('ROLLBACK'),release:async()=>{}});
 const db={createQueryRunner:runner,query:manager.query,transaction:async(_mode,fn)=>fn(manager)};
 const events=[];const service=new OrdersService({findOneBy:where=>manager.findOneBy(OrderEntity,where)},{},db,{},{invalidate:async()=>{}},{changed:()=>events.push('sse')},{notifyRooms:(r,e)=>events.push([r,e]),publish:async(e,r)=>events.push([e,r])});
 const dto={tableId:3,tableCode:code,requestKey:randomUUID(),guestName:'Test Guest',items:[{productId:'coffee',quantity:1}]};
 return {service,dto,calls,notes,approvals,orders,submissions,events,stock:()=>stockNow,setStock:n=>stockNow=n,expire:()=>timeExpired=true,table};
}
test('exception is separate: no order, stock, or kitchen notification; replay and approval create exactly one order',async()=>{
 const f=fixture();const a=await f.service.create(f.dto,null,null);assert.equal(a.approval.status,'pending');assert.equal(a.approval.amount,20);assert.equal(a.approval.balance,61);assert.equal(f.orders.length,0);assert.equal(f.stock(),20);assert.deepEqual(f.notes.map(n=>n.kind),['approval_requested','approval_requested']);
 const replay=await f.service.create(f.dto,null,null);assert.equal(replay.replayed,true);assert.equal(f.approvals.length,1);
 const decision=await f.service.decideApproval(1,5,true);assert.equal(decision.approval.status,'authorized');assert.equal(f.orders.length,0);assert.equal(f.stock(),20);const issued=await f.service.issueApprovalCode(1,8);assert.match(issued.code,/^\d{6}$/);await f.service.confirmApproval(1,null,1,issued.code);assert.equal(f.orders.length,1);assert.equal(f.stock(),19);assert.equal(f.approvals[0].decided_by,5);assert.ok(f.notes.some(n=>n.kind==='order_created'));assert.ok(f.events.some(e=>Array.isArray(e)&&e[0]==='order.created'));
 const again=await f.service.decideApproval(1,5,true);assert.equal(again.replayed,true);assert.equal(f.stock(),19);assert.equal(f.orders.length,1);
 const privateView=await f.service.guestApproval(1);assert.equal(privateView.orderId,undefined);assert.match(privateView.trackingToken,/^[A-HJ-NP-Z2-9]{10}$/);
});
test('ordinary order at 80 DT creates the order immediately',async()=>{const f=fixture({balance:60});const r=await f.service.create(f.dto,null,null);assert.equal(r.id,19);assert.equal(f.approvals.length,0);assert.equal(f.stock(),19);});
test('refusal and expiry leave stock and orders unchanged',async()=>{for(const status of ['refused','expired']){const f=fixture();await f.service.create(f.dto,null,null);if(status==='expired')f.expire();const r=await f.service.decideApproval(1,5,status==='expired','Motif de test');assert.equal(r.approval.status,status);assert.equal(f.stock(),20);assert.equal(f.orders.length,0);}});
test('approval rechecks actual stock and invalidates a stale request',async()=>{const f=fixture();await f.service.create(f.dto,null,null);f.setStock(0);await f.service.decideApproval(1,5,true);const issued=await f.service.issueApprovalCode(1,8);await assert.rejects(()=>f.service.confirmApproval(1,null,1,issued.code),/Stock insuffisant/);assert.equal(f.approvals[0].status,'refused');assert.equal(f.orders.length,0);assert.equal(f.stock(),0);});
test('request rate and one pending approval per table block subsequent requests',async()=>{const f=fixture();await f.service.create(f.dto,null,null);await assert.rejects(()=>f.service.create({...f.dto,requestKey:randomUUID()},null,null),/déjà en attente/);const rate=fixture({rates:2});await assert.rejects(()=>rate.service.create(rate.dto,null,null),e=>e.getStatus()===429);});
test('manager decision endpoint has only gerant role and approval DTO projection hides scope hashes',()=>{assert.deepEqual(Reflect.getMetadata(ROLES_KEY,OrdersController.prototype.decide),['gerant']);const view=approvalView({id:1,preview_json:[],scope_hash:'private',access_hash:'private',request_key:'private'});assert.equal(view.scope_hash,undefined);assert.equal(view.access_hash,undefined);assert.equal(view.request_key,undefined);});

test('code cannot be issued before manager, incorrect attempts commit, scope isolated and reissue invalidates previous code',async()=>{const f=fixture();await f.service.create(f.dto,null,null);await assert.rejects(()=>f.service.issueApprovalCode(1,8));await f.service.decideApproval(1,5,true);const a=await f.service.issueApprovalCode(1,8);await assert.rejects(()=>f.service.confirmApproval(1,null,2,a.code));const b=await f.service.issueApprovalCode(1,8);const wrong=b.code==='000000'?'000001':'000000';for(let i=0;i<3;i++)await assert.rejects(()=>f.service.confirmApproval(1,null,1,wrong),/Code invalide/);assert.equal(f.approvals[0].code_attempts,3);await assert.rejects(()=>f.service.confirmApproval(1,null,1,b.code));assert.equal(f.orders.length,0);assert.equal(f.stock(),20);});
test('schema preflight refuses partial installation without DDL',async()=>{const {assertSchemaReady}=require('../dist/schema-readiness.js');await assert.rejects(()=>assertSchemaReady({query:async(sql)=>{assert.match(sql,/information_schema/);return []}}),/revoked_auth_sessions/);});
test('code expiry rejects confirmation and does not decrement stock; code issuance role is only serveur',async()=>{const f=fixture();await f.service.create(f.dto,null,null);await f.service.decideApproval(1,5,true);const {code}=await f.service.issueApprovalCode(1,8);f.approvals[0].code_expired=1;await assert.rejects(()=>f.service.confirmApproval(1,null,1,code),/Code invalide/);assert.equal(f.stock(),20);assert.equal(f.orders.length,0);assert.deepEqual(Reflect.getMetadata(ROLES_KEY,OrdersController.prototype.issueCode),['serveur']);});
