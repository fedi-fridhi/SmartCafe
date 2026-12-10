import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);require('reflect-metadata');
const {TableEmailAccessService}=require('../dist/orders/table-email-access.service.js');
const {hashSecret}=require('../dist/orders/order-protection.js');
const secret='a'.repeat(64), email='guest@example.test';
function fixture({status='libre',cleanliness='propre',account=null,reserved=false,quota=0}={}){
 const table={id:1,status,cleanliness,archived:0,table_number:6,occupied_since:status==='occupee'?new Date(0):null};
 let row=null,grant=null,notices=[],otpCalls=0;
 const m={query:async(sql,args=[])=>{
  if(sql.includes('FROM cafe_tables WHERE id=? FOR UPDATE'))return [table];
  if(sql.startsWith('SELECT id,role,active FROM users'))return account?[account]:[];
  if(sql.includes('FROM table_access_requests WHERE request_hash='))return row&&row.request_hash===args[0]?[row]:[];
  if(sql.startsWith('SELECT COUNT(*) n FROM table_access_requests'))return [{n:quota}];
  if(sql.startsWith('SELECT id FROM table_access_requests'))return row&&row.status==='pending'?[row]:[];
  if(sql.startsWith('INSERT INTO table_access_requests')){row={id:9,request_hash:args[0],table_id:args[1],email:args[2],customer_name:args[3],client_id:args[4],occupation_started_at:args[5],status:'pending',valid:1};return {insertId:9};}
  if(sql.startsWith('INSERT INTO notifications')){notices.push(args);return {insertId:notices.length};}
  if(sql.startsWith('SELECT table_id FROM table_access_requests'))return row?[row]:[];
  if(sql.includes('FROM table_access_requests WHERE id=? FOR UPDATE'))return row?[row]:[];
  if(sql.startsWith('SELECT id FROM reservations'))return reserved?[{id:5}]:[];
  if(sql.startsWith('UPDATE cafe_tables')){table.status='occupee';table.occupied_since=new Date(1000);return {};}
  if(sql.startsWith('SELECT occupied_since FROM cafe_tables'))return [table];
  if(sql.startsWith('INSERT INTO table_email_access')){grant=args;return {};}
  if(sql.startsWith('UPDATE table_access_requests SET status=')){row.status=args[0];return {};}
  if(sql.startsWith('SELECT a.email'))return grant?[{email}]:[];
  throw Error(sql);
 }};
 const svc=new TableEmailAccessService({...m,transaction:async fn=>fn(m)},{request:async()=>{otpCalls++;return {ok:true}}});
 return {svc,table,row:()=>row,grant:()=>grant,notices,otpCalls:()=>otpCalls};
}
const submit=f=>f.svc.requestPresence(1,' GUEST@example.test ','Guest Test',secret);
test('guest creates pending request, two role notifications, no grant or OTP before approval; retry deduplicated',async()=>{const f=fixture();assert.equal((await submit(f)).status,'pending');assert.equal(f.table.status,'libre');assert.equal(f.grant(),null);assert.equal(f.row().request_hash,hashSecret(secret));assert.deepEqual(f.notices.map(n=>n.at(-1)),['serveur','gerant']);await assert.rejects(()=>f.svc.request(1,email),/autoriser/);assert.equal(f.otpCalls(),0);assert.equal((await submit(f)).replayed,true);assert.equal(f.notices.length,2);});
test('staff accepts once, occupies free clean table and permits OTP',async()=>{const f=fixture();await submit(f);assert.equal((await f.svc.decidePresence(9,true,4)).status,'approved');assert.equal(f.table.status,'occupee');assert.equal(f.grant()[1],email);assert.equal((await f.svc.presenceStatus(secret)).status,'approved');assert.equal((await f.svc.decidePresence(9,true,5)).replayed,true);await f.svc.request(1,email);assert.equal(f.otpCalls(),1);});
test('refusal never grants access or sends OTP and cannot be overwritten',async()=>{const f=fixture();await submit(f);await f.svc.decidePresence(9,false,4);assert.equal((await f.svc.decidePresence(9,true,5)).status,'refused');assert.equal(f.grant(),null);await assert.rejects(()=>f.svc.request(1,email),/autoriser/);assert.equal(f.table.status,'libre');});
test('staff and registered client addresses rejected for guest request',async()=>{for(const role of ['serveur','barista','gerant','admin','client']){const f=fixture({account:{id:3,role,active:0}});await assert.rejects(()=>submit(f),role==='client'?/Connectez-vous/:/réservée au personnel/);assert.equal(f.notices.length,0);}});
test('authenticated client identity bound to request',async()=>{const f=fixture({account:{id:3,role:'client',active:1}});const user={id:3,email,role:'client'};await f.svc.requestPresence(1,'other@example.test','Client',secret,user);assert.equal(f.row().client_id,3);await assert.rejects(()=>f.svc.presenceStatus(secret),/introuvable/);assert.equal((await f.svc.presenceStatus(secret,user)).status,'pending');});
test('dirty, reserved, stale or expired requests cannot install table',async()=>{await assert.rejects(()=>submit(fixture({cleanliness:'a_nettoyer'})),/disponible/);const f=fixture({reserved:true});await submit(f);await assert.rejects(()=>f.svc.decidePresence(9,true,4),/réservée/);assert.equal(f.grant(),null);const g=fixture({status:'occupee'});await submit(g);g.table.occupied_since=new Date(9999);await assert.rejects(()=>g.svc.decidePresence(9,true,4),/changé/);g.row().valid=0;await assert.rejects(()=>g.svc.decidePresence(9,true,4),/expirée/);});
test('quota and secret mismatch reject without notifications',async()=>{const f=fixture({quota:5});await assert.rejects(()=>submit(f),/Trop de demandes/);assert.equal(f.notices.length,0);const g=fixture();await submit(g);await assert.rejects(()=>g.svc.requestPresence(1,'other@example.test','Guest',secret),/invalide/);assert.equal(g.notices.length,2);});
