import { Test } from '@nestjs/testing';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { DataSource } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import { randomUUID, randomBytes, createHash } from 'node:crypto';
import { AppModule } from '../src/app.module.js';

// Exclusively the disposable database from scripts/test-isolated-mysql.mjs.
describe('Exceptional orders — real MySQL',()=>{
 let app:INestApplication,db:DataSource;let manager:string,server:string,barista:string,client:string,other:string;
 const accountEmails=new Map<string,string>();let sequence=0;const tag=randomBytes(4).toString('hex');
 const env={ORDER_MAX_ITEM_QUANTITY:'5',ORDER_MAX_TOTAL_QUANTITY:'10',ORDER_MAX_DISTINCT_PRODUCTS:'10',ORDER_MAX_TOTAL_TND:'80',ORDER_MAX_PENDING_PER_TABLE_SESSION:'2',ORDER_RATE_LIMIT_PER_MINUTE:'2',ORDER_RATE_LIMIT_PER_10_MINUTES:'5',ORDER_PUBLIC_HARD_LIMIT_TND:'200',ORDER_STAFF_HARD_LIMIT_TND:'500',ORDER_APPROVAL_EXPIRY_MINUTES:'10'};
 const oldEnv=new Map<string,string|undefined>();
 async function account(role:string){const email=`approval-${role}-${++sequence}-${tag}@example.test`;const password='Test-Approval-123!';const {insertId}=await db.query('INSERT INTO users(name,email,password_hash,role,active) VALUES(?,?,?,?,1)',['Test '+role,email,await bcrypt.hash(password,10),role]);await db.query('INSERT INTO user_email_verifications(user_id,email,verified_at) VALUES(?,?,UTC_TIMESTAMP(3))',[insertId,email]);const r=await request(app.getHttpServer()).post('/api/auth/login').send({email,password}).expect(200);const cookie=String(r.headers['set-cookie'][0]).split(';')[0]!;accountEmails.set(cookie,email);return cookie;}
 async function grant(tableId:number){
  const email=`guest-${++sequence}-${tag}@example.test`;
  const pending=await request(app.getHttpServer()).post('/api/orders/table-access/presence').send({tableId,email,name:'Test guest',secret:randomBytes(32).toString('hex')}).expect(201);
  await request(app.getHttpServer()).patch(`/api/orders/table-access/presence/${pending.body.id}`).set('Cookie',server).send({accept:true}).expect(200);
  const token=Array.from(randomBytes(16),b=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b&31]).join('');
  await db.query('UPDATE table_email_access SET token_hash=? WHERE table_id=? AND email=?',[createHash('sha256').update(token).digest('hex'),tableId,email]);
  const clientPresence=await request(app.getHttpServer()).post('/api/orders/table-access/presence').set('Cookie',client).send({tableId,email:accountEmails.get(client),name:'Test client',secret:randomBytes(32).toString('hex')}).expect(201);
  await request(app.getHttpServer()).patch(`/api/orders/table-access/presence/${clientPresence.body.id}`).set('Cookie',server).send({accept:true}).expect(200);
  const r=await request(app.getHttpServer()).post('/api/orders/table-access/client').set('Cookie',client).send({tableId}).expect(201);
  return {tableId,tableCode:`smartcafe_table_access=${token}`,clientAccess:String(r.headers['set-cookie'][0]).split(';')[0]!};
 }
 async function install(){const tableId=Number((await db.query("INSERT INTO cafe_tables(table_number,capacity,zone,status,cleanliness) VALUES(?,4,'Salle','libre','propre')",[9000000+randomBytes(3).readUIntBE(0,3)])).insertId);await request(app.getHttpServer()).patch(`/api/tables/${tableId}/status`).set('Cookie',server).send({status:'occupee'}).expect(200);return grant(tableId);}
 async function product(price:number){const id=randomBytes(5).toString('hex');await db.query("INSERT INTO products(id,name,description,price,cost_price,category,image,available,stock_quantity) VALUES(?,'Café test','Test',?,1,'cafes','',1,100)",[id,price]);return id;}
 function guest(table:{tableId:number;tableCode:string},productId:string,quantity=1,key=randomUUID()){return request(app.getHttpServer()).post('/api/orders/guest').set('Cookie',table.tableCode).send({tableId:table.tableId,guestName:'Visiteur Test',requestKey:key,items:[{productId,quantity}]});}
 function submit(table:{tableId:number;tableCode:string;clientAccess:string},productId:string,quantity=1){return request(app.getHttpServer()).post('/api/orders').set('Cookie',[client,table.clientAccess]).send({tableId:table.tableId,requestKey:randomUUID(),items:[{productId,quantity}]});}
 async function serve(id:number){for(const status of ['acceptee','en_preparation','prete','servie'])await request(app.getHttpServer()).patch(`/api/orders/${id}/status`).set('Cookie',status==='servie'?server:barista).send({status}).expect(200);}
 async function stock(id:string){return Number((await db.query('SELECT stock_quantity AS n FROM products WHERE id=?',[id]))[0].n);}
 async function countOrders(tableId:number){return Number((await db.query('SELECT COUNT(*) AS n FROM orders WHERE table_id=?',[tableId]))[0].n);}
 async function age(tableId:number){await db.query('UPDATE order_submissions SET created_at=DATE_SUB(UTC_TIMESTAMP(3),INTERVAL 11 MINUTE) WHERE table_id=?',[tableId]);await db.query('UPDATE order_approvals SET created_at=DATE_SUB(UTC_TIMESTAMP(3),INTERVAL 11 MINUTE) WHERE table_id=?',[tableId]);}
 beforeAll(async()=>{if(process.env.DB_DATABASE!=='smartcafe_e2e')throw new Error('Base temporaire requise');for(const [k,v] of Object.entries(env)){oldEnv.set(k,process.env[k]);process.env[k]=v;}const module=await Test.createTestingModule({imports:[AppModule]}).compile();app=module.createNestApplication();app.use(cookieParser());app.useGlobalPipes(new ValidationPipe({whitelist:true,forbidNonWhitelisted:true,transform:true}));app.setGlobalPrefix('api');await app.init();db=module.get(DataSource);manager=await account('gerant');server=await account('serveur');barista=await account('barista');client=await account('client');other=await account('client');},30000);
 afterAll(async()=>{try{if(app)await app.close();}finally{for(const [k,v] of oldEnv){if(v===undefined)delete process.env[k];else process.env[k]=v;}}});
 it('20 + 60 = 80 normally; 81 cumulative needs approval; one actual order after concurrent decisions',async()=>{
  const table=await install(),p20=await product(20),p1=await product(1);
  const a=await submit(table,p20).expect(201);expect(a.body.total).toBe(20);await serve(a.body.id);
  const b=await submit(table,p20,3).expect(201);expect(b.body.total).toBe(60);await serve(b.body.id);await age(table.tableId);
  const key=randomUUID();const pending=await guest(table,p1,1,key).expect(201);expect(pending.body.approval).toMatchObject({status:'pending',balance:80,amount:1});const id=pending.body.approval.id;const cookie=String((pending.headers['set-cookie'] as unknown as string[]).find((c:string)=>c.startsWith('smartcafe_guest_approval_session='))).split(';')[0]!;
  expect(await countOrders(table.tableId)).toBe(2);expect(await stock(p1)).toBe(100);
  const replay=await guest(table,p1,1,key).expect(201);expect(replay.body.approval.id).toBe(id);
  await guest(table,p1).expect(409); // same table already has one active exceptional request
  for(const c of [server,barista,client])await request(app.getHttpServer()).patch(`/api/orders/approvals/${id}`).set('Cookie',c).send({accept:true}).expect(403);
  const g=await request(app.getHttpServer()).get('/api/orders/approvals/guest').set('Cookie',cookie).expect(200);expect(g.body.approval.status).toBe('pending');expect(g.body.approval.orderId).toBeUndefined();
  expect((await request(app.getHttpServer()).get('/api/orders/approvals/guest').expect(200)).body.approval).toBeNull();
  expect((await request(app.getHttpServer()).get('/api/notifications').set('Cookie',manager).expect(200)).body).toEqual(expect.arrayContaining([expect.objectContaining({kind:'approval_requested',resourceId:id})]));
  const decide=()=>request(app.getHttpServer()).patch(`/api/orders/approvals/${id}`).set('Cookie',manager).send({accept:true});const results=await Promise.all([decide(),decide()]);expect(results.map(r=>r.status)).toEqual([200,200]);expect(results.map(r=>r.body.approval.status)).toEqual(['authorized','authorized']);expect(await countOrders(table.tableId)).toBe(2);expect(await stock(p1)).toBe(100);
  const code=await request(app.getHttpServer()).post(`/api/orders/approvals/${id}/code`).set('Cookie',server).expect(201);expect(code.body.code).toMatch(/^\d{6}$/);const confirm=()=>request(app.getHttpServer()).post(`/api/orders/approvals/${id}/confirm`).set('Cookie',cookie).send({code:code.body.code});const confirmations=await Promise.all([confirm(),confirm()]);expect(confirmations.map(r=>r.status)).toEqual([201,201]);expect(await countOrders(table.tableId)).toBe(3);expect(await stock(p1)).toBe(99);
  const done=await request(app.getHttpServer()).get('/api/orders/approvals/guest').set('Cookie',cookie).expect(200);expect(done.body.approval.status).toBe('approved');expect(done.body.approval.trackingToken).toMatch(/^[A-HJ-NP-Z2-9]{10}$/);expect(done.body.approval.orderId).toBeUndefined();
  const kitchen=await request(app.getHttpServer()).get('/api/orders/kitchen').set('Cookie',barista).expect(200);expect(kitchen.body).toEqual(expect.arrayContaining([expect.objectContaining({reference:done.body.approval.reference})]));
 });
 it('hard limits, refusal, expiry, stock revalidation and ownership',async()=>{
  client=await account('client');const table=await install(),p=await product(90),huge=await product(201);
  await submit(table,huge).expect(400);await submit(table,p,21).expect(400);
  const a=await submit(table,p).expect(201);expect(a.body.approval.status).toBe('pending');let id=a.body.approval.id;
  const others=await request(app.getHttpServer()).get('/api/orders/approvals/mine').set('Cookie',other).expect(200);expect(others.body.some((r:any)=>r.id===id)).toBe(false);
  await request(app.getHttpServer()).patch(`/api/orders/approvals/${id}`).set('Cookie',manager).send({accept:false,reason:'Test refus'}).expect(200);expect(await stock(p)).toBe(100);expect(await countOrders(table.tableId)).toBe(0);
  await age(table.tableId);const b=await submit(table,p).expect(201);id=b.body.approval.id;await db.query('UPDATE order_approvals SET expires_at=DATE_SUB(UTC_TIMESTAMP(3),INTERVAL 1 SECOND) WHERE id=?',[id]);const expired=await request(app.getHttpServer()).patch(`/api/orders/approvals/${id}`).set('Cookie',manager).send({accept:true}).expect(200);expect(expired.body.approval.status).toBe('expired');expect(await stock(p)).toBe(100);
  await age(table.tableId);const c=await submit(table,p).expect(201);id=c.body.approval.id;await db.query('UPDATE products SET stock_quantity=0 WHERE id=?',[p]);await request(app.getHttpServer()).patch(`/api/orders/approvals/${id}`).set('Cookie',manager).send({accept:true}).expect(200);const code=await request(app.getHttpServer()).post(`/api/orders/approvals/${id}/code`).set('Cookie',server).expect(201);await request(app.getHttpServer()).post(`/api/orders/approvals/${id}/confirm`).set('Cookie',client).send({code:code.body.code}).expect(409);expect((await db.query('SELECT status FROM order_approvals WHERE id=?',[id]))[0].status).toBe('refused');expect(await countOrders(table.tableId)).toBe(0);
 });
 it('payment restores capacity and previous table code cannot authorize a new occupation',async()=>{
  client=await account('client');const table=await install(),p=await product(80),small=await product(20);
  const order=await submit(table,p).expect(201);await serve(order.body.id);
  await request(app.getHttpServer()).post(`/api/orders/${order.body.id}/payments`).set('Cookie',server).send({method:'especes',amount:80,tip:2,requestKey:randomUUID()}).expect(201);
  const next=await submit(table,small).expect(201);expect(next.body.approval).toBeUndefined();await serve(next.body.id);await request(app.getHttpServer()).post(`/api/orders/${next.body.id}/payments`).set('Cookie',server).send({method:'especes',amount:20,requestKey:randomUUID()}).expect(201);
  await request(app.getHttpServer()).post(`/api/tables/${table.tableId}/departure`).set('Cookie',server).expect(201);
  await guest(table,small).expect(409); // departure leaves a table requiring cleaning; access cannot be used
  await request(app.getHttpServer()).patch(`/api/tables/${table.tableId}/cleanliness`).set('Cookie',server).send({cleanliness:'nettoyage_en_cours'}).expect(200);await request(app.getHttpServer()).patch(`/api/tables/${table.tableId}/cleanliness`).set('Cookie',server).send({cleanliness:'propre'}).expect(200);await request(app.getHttpServer()).patch(`/api/tables/${table.tableId}/status`).set('Cookie',server).send({status:'occupee'}).expect(200);
  const renewed=await grant(table.tableId);const after=await guest(renewed,small).expect(201);expect(after.body.approval).toBeUndefined();
 });
});
