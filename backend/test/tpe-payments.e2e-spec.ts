import { Test } from '@nestjs/testing';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { DataSource } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import { randomBytes, randomUUID, createHash } from 'node:crypto';
import { AppModule } from '../src/app.module.js';

describe('Physical TPE Payment Workflow (E2E + MySQL)', () => {
  let app: INestApplication;
  let db: DataSource;
  const tag = randomUUID().slice(0, 8);
  const password = 'Password123!';
  const userIds: number[] = [];
  const tableIds: number[] = [];
  const productIds: string[] = [];
  const orderIds: number[] = [];

  async function seedUser(role: 'serveur' | 'client' | 'barista' | 'gerant', suffix: string) {
    const email = `tpe-${role}-${suffix}-${tag}@example.test`;
    const hash = await bcrypt.hash(password, 10);
    const res = await db.query(
      'INSERT INTO users (name, email, password_hash, role, active) VALUES (?, ?, ?, ?, 1)',
      [`TPE ${role}`, email, hash, role],
    );
    const id = Number(res.insertId);
    userIds.push(id);
    await db.query(
      'INSERT INTO user_email_verifications (user_id, email, verified_at) VALUES (?, ?, UTC_TIMESTAMP(3))',
      [id, email],
    );
    const login = await request(app.getHttpServer()).post('/api/auth/login').send({ email, password }).expect(200);
    return { id, email, cookie: login.headers['set-cookie'][0] };
  }

  async function installAndIssue(tableId:number,cookie:string,email:string,clientCookie?:string) {
    await request(app.getHttpServer()).patch(`/api/tables/${tableId}/status`).set('Cookie',cookie).send({status:'occupee'}).expect(200);
    const pending=request(app.getHttpServer()).post('/api/orders/table-access/presence');
    if(clientCookie)pending.set('Cookie',clientCookie);
    const presence=await pending.send({tableId,email,name:'Test client',secret:randomBytes(32).toString('hex')}).expect(201);
    await request(app.getHttpServer()).patch(`/api/orders/table-access/presence/${presence.body.id}`).set('Cookie',cookie).send({accept:true}).expect(200);
    if(clientCookie){const r=await request(app.getHttpServer()).post('/api/orders/table-access/client').set('Cookie',clientCookie).send({tableId}).expect(201);return String(r.headers['set-cookie'][0]).split(';')[0]!;}
    // Isolated fixture for the payment test: OTP delivery is not under test here.
    const token=Array.from(randomBytes(16),b=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b&31]).join('');
    await db.query('UPDATE table_email_access SET token_hash=? WHERE table_id=? AND email=?',[createHash('sha256').update(token).digest('hex'),tableId,email]);return `smartcafe_table_access=${token}`;
  }

  beforeAll(async () => {
    if (process.env.DB_DATABASE !== 'smartcafe_e2e') throw new Error('Utiliser exclusivement le serveur MySQL temporaire smartcafe_e2e');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    app.setGlobalPrefix('api');
    await app.init();
    db = moduleRef.get(DataSource);
  }, 30000);

  afterAll(async () => {
    try {
      if (db) {
        if (userIds.length) {
          await db.query(`DELETE FROM notifications WHERE recipient_user_id IN (${userIds.map(() => '?').join(',')})`, userIds);
          await db.query(`DELETE FROM loyalty_transactions WHERE client_id IN (${userIds.map(() => '?').join(',')})`, userIds);
          await db.query(`DELETE FROM loyalty_accounts WHERE client_id IN (${userIds.map(() => '?').join(',')})`, userIds);
        }
        if (orderIds.length) {
          await db.query(`DELETE FROM tpe_payment_requests WHERE order_id IN (${orderIds.map(() => '?').join(',')})`, orderIds);
          await db.query(`DELETE FROM order_submissions WHERE order_id IN (${orderIds.map(() => '?').join(',')})`, orderIds);
          await db.query(`DELETE FROM payment_records WHERE order_id IN (${orderIds.map(() => '?').join(',')})`, orderIds);
          await db.query(`DELETE FROM order_items WHERE order_id IN (${orderIds.map(() => '?').join(',')})`, orderIds);
          await db.query(`DELETE FROM orders WHERE id IN (${orderIds.map(() => '?').join(',')})`, orderIds);
        }
        if (tableIds.length) {
          await db.query(`DELETE FROM table_order_access WHERE table_id IN (${tableIds.map(() => '?').join(',')})`, tableIds);
          await db.query(`DELETE FROM table_email_access WHERE table_id IN (${tableIds.map(() => '?').join(',')})`, tableIds);
          await db.query(`DELETE FROM table_occupancy_sessions WHERE table_id IN (${tableIds.map(() => '?').join(',')})`, tableIds);
          await db.query(`DELETE FROM cafe_tables WHERE id IN (${tableIds.map(() => '?').join(',')})`, tableIds);
        }
        if (productIds.length) await db.query(`DELETE FROM products WHERE id IN (${productIds.map(() => '?').join(',')})`, productIds);
        if (userIds.length) {
          await db.query(`DELETE FROM user_email_verifications WHERE user_id IN (${userIds.map(() => '?').join(',')})`, userIds);
          await db.query(`DELETE FROM users WHERE id IN (${userIds.map(() => '?').join(',')})`, userIds);
        }
      }
    } finally {
      if (app) await app.close();
    }
  }, 30000);

  it('enforces client PENDING request, blocks client self-confirmation, handles FAILED TPE, concurrent server confirmation, PDF, loyalty & table reset', async () => {
    const client = await seedUser('client', 'c');
    const serveur = await seedUser('serveur', 's');
    const barista = await seedUser('barista','b');
    const gerant = await seedUser('gerant','g');
    await request(app.getHttpServer()).get('/api/orders/kitchen').set('Cookie',serveur.cookie).expect(403);
    await request(app.getHttpServer()).get('/api/orders/kitchen').set('Cookie',barista.cookie).expect(200);
    await request(app.getHttpServer()).get('/api/payments/pending').set('Cookie',barista.cookie).expect(403);
    await request(app.getHttpServer()).get('/api/users').set('Cookie',barista.cookie).expect(403);
    await request(app.getHttpServer()).post('/api/users').set('Cookie',gerant.cookie).send({name:'Test interdit',email:`forbidden-${tag}@example.test`,password,role:'admin'}).expect(400);
    const created = await request(app.getHttpServer()).post('/api/users').set('Cookie',gerant.cookie).send({name:'Test Barista',email:`new-barista-${tag}@example.test`,password,role:'barista'}).expect(201);
    userIds.push(created.body.id); expect(created.body.role).toBe('barista'); expect(created.body.passwordHash).toBeUndefined();
    await request(app.getHttpServer()).patch(`/api/users/${created.body.id}`).set('Cookie',gerant.cookie).send({name:'Barista modifié'}).expect(200);
    await request(app.getHttpServer()).patch(`/api/users/${created.body.id}/deactivate`).set('Cookie',gerant.cookie).expect(200);
    await request(app.getHttpServer()).patch(`/api/users/${created.body.id}/reactivate`).set('Cookie',gerant.cookie).expect(200);

    const tableNumber = 4000000 + randomBytes(3).readUIntBE(0, 3);
    const tableId = Number((await db.query("INSERT INTO cafe_tables (table_number, capacity, zone, status, cleanliness) VALUES (?, 4, 'Salle', 'libre', 'propre')", [tableNumber])).insertId);
    tableIds.push(tableId);

    const productId = `t${tag.slice(0, 8)}`;
    await db.query("INSERT INTO products (id, name, description, price, cost_price, category, image, available) VALUES (?, 'Latte TPE', 'Test', 12.00, 4.00, 'cafes', '', 1)", [productId]);
    productIds.push(productId);

    const tableCode=await installAndIssue(tableId,serveur.cookie,client.email,client.cookie);
    const payload={tableId,requestKey:randomUUID(),items:[{productId,quantity:1}]};
    await request(app.getHttpServer()).post('/api/orders').set('Cookie',client.cookie).send({...payload,requestKey:randomUUID(),items:[{productId,quantity:10000}]}).expect(400);
    await request(app.getHttpServer()).post('/api/orders').set('Cookie',client.cookie).send({...payload,requestKey:randomUUID(),tableCode:'AAAAAAAAAAAAAAAA'}).expect(400);
    const orderRes = await request(app.getHttpServer())
      .post('/api/orders')
      .set('Cookie', [client.cookie,tableCode])
      .send(payload)
      .expect(201);
    const orderId = orderRes.body.id;
    orderIds.push(orderId);
    const replay=await request(app.getHttpServer()).post('/api/orders').set('Cookie',[client.cookie,tableCode]).send(payload).expect(201);
    expect(replay.body.id).toBe(orderId);
    expect(replay.body.replayed).toBe(true);
    const kitchen = await request(app.getHttpServer()).get('/api/orders/kitchen').set('Cookie',barista.cookie).expect(200);
    const kitchenOrder = kitchen.body.find((o: any) => o.id === orderId);
    expect(kitchenOrder).toMatchObject({customerName:'TPE client',tableNumber,status:'en_attente'});
    expect(kitchenOrder.email).toBeUndefined();expect(kitchenOrder.total).toBeUndefined();

    await request(app.getHttpServer()).patch(`/api/orders/${orderId}/status`).set('Cookie',serveur.cookie).send({status:'acceptee'}).expect(403);
    for (const status of ['acceptee', 'en_preparation', 'prete', 'servie']) {
      await request(app.getHttpServer()).patch(`/api/orders/${orderId}/status`).set('Cookie', status==='servie'?serveur.cookie:barista.cookie).send({ status }).expect(200);
    }
    const servedKitchen = await request(app.getHttpServer()).get('/api/orders/kitchen').set('Cookie',barista.cookie).expect(200);
    expect(servedKitchen.body.some((o: any) => o.id === orderId)).toBe(false);
    for (const tip of [-1,1.234,1000000]) await request(app.getHttpServer()).post('/api/payments/request').set('Cookie',client.cookie).send({orderId,method:'CARD_TPE',tip}).expect(400);
    await request(app.getHttpServer()).post('/api/payments/request').set('Cookie',barista.cookie).send({orderId,method:'CASH',tip:0}).expect(403);

    // 1. Client requests CARD_TPE with 3.00 DT tip -> PENDING
    const failReq = await request(app.getHttpServer())
      .post('/api/payments/request')
      .set('Cookie', client.cookie)
      .send({ orderId, method: 'CARD_TPE', tip: 3 })
      .expect(201);
    expect(failReq.body.status).toBe('PENDING');
    expect(Number(failReq.body.totalAmount)).toBe(15);
    await request(app.getHttpServer()).post(`/api/orders/${orderId}/payments`).set('Cookie',serveur.cookie)
      .send({method:'especes',amount:12,requestKey:randomUUID()}).expect(409);

    // 2. Client CANNOT confirm their own payment (403)
    await request(app.getHttpServer())
      .post(`/api/payments/${failReq.body.id}/confirm`)
      .set('Cookie', client.cookie)
      .send({ tpeReference: 'HACK-001' })
      .expect(403);

    // 3. Server marks first TPE attempt FAILED
    const failed = await request(app.getHttpServer())
      .post(`/api/payments/${failReq.body.id}/fail`)
      .set('Cookie', serveur.cookie)
      .send({ status: 'FAILED' })
      .expect(201);
    expect(failed.body.status).toBe('FAILED');

    // 4. Client retries CARD_TPE with 2.00 DT tip -> PENDING, visible in server pending list
    const retryReq = await request(app.getHttpServer())
      .post('/api/payments/request')
      .set('Cookie', client.cookie)
      .send({ orderId, method: 'CARD_TPE', tip: 2 })
      .expect(201);

    const pendingList = await request(app.getHttpServer()).get('/api/payments/pending').set('Cookie', serveur.cookie).expect(200);
    expect(pendingList.body.some((p: any) => p.id === retryReq.body.id)).toBe(true);

    // 5. Concurrent confirmation by server -> only 1 payment_record created
    const [c1, c2] = await Promise.all([
      request(app.getHttpServer()).post(`/api/payments/${retryReq.body.id}/confirm`).set('Cookie', serveur.cookie).send({ tpeReference: 'TPE-778899' }),
      request(app.getHttpServer()).post(`/api/payments/${retryReq.body.id}/confirm`).set('Cookie', serveur.cookie).send({ tpeReference: 'TPE-778899' }),
    ]);
    expect([c1.status, c2.status]).toEqual([201, 201]);
    const records = await db.query("SELECT id, tpe_reference, method, tip FROM payment_records WHERE order_id = ? AND kind = 'payment'", [orderId]);
    expect(records).toHaveLength(1);
    expect(records[0].tpe_reference).toBe('TPE-778899');
    expect(records[0].method).toBe('carte_sur_place');
    expect(Number(records[0].tip)).toBe(2);

    // 6. PDF receipt + loyalty + table release
    const pdfRes = await request(app.getHttpServer()).get(`/api/orders/${orderId}/receipts/${records[0].id}/pdf`).set('Cookie', client.cookie).expect(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');

    const loyalty = await db.query('SELECT balance FROM loyalty_accounts WHERE client_id = ?', [client.id]);
    const setting = await db.query('SELECT points_per_dt FROM loyalty_settings WHERE id=1');
    expect(Number(loyalty[0]?.balance ?? 0)).toBe(Math.floor(12*Number(setting[0]?.points_per_dt ?? 1)));

    const dep = await request(app.getHttpServer()).post(`/api/tables/${tableId}/departure`).set('Cookie', serveur.cookie).expect(201);
    expect(dep.body.status).toBe('libre');
    await request(app.getHttpServer()).patch(`/api/tables/${tableId}/cleanliness`).set('Cookie',serveur.cookie).send({cleanliness:'nettoyage_en_cours'}).expect(200);
    await request(app.getHttpServer()).patch(`/api/tables/${tableId}/cleanliness`).set('Cookie',serveur.cookie).send({cleanliness:'propre'}).expect(200);
    const guestName='Guest TPE Test';
    const guestCode=await installAndIssue(tableId,serveur.cookie,`guest-${tag}@example.test`);
    const guest=await request(app.getHttpServer()).post('/api/orders/guest').set('Cookie',guestCode).send({guestName,tableId,requestKey:randomUUID(),items:[{productId,quantity:1}]}).expect(201);
    orderIds.push(guest.body.id);
    for (const status of ['acceptee','en_preparation','prete','servie']) await request(app.getHttpServer()).patch(`/api/orders/${guest.body.id}/status`).set('Cookie',status==='servie'?serveur.cookie:barista.cookie).send({status}).expect(200);
    const trackingToken=guest.body.trackingToken;
    await request(app.getHttpServer()).post('/api/payments/guest/request').send({guestName:'Wrong name',trackingToken,method:'CASH',tip:2}).expect(404);
    const cash=await request(app.getHttpServer()).post('/api/payments/guest/request').send({guestName,trackingToken,method:'CASH',tip:2.25}).expect(201);
    expect(Number(cash.body.totalAmount)).toBe(14.25);
    const tracked=await request(app.getHttpServer()).post('/api/orders/guest/track').send({guestName,trackingToken}).expect(201);
    expect(tracked.body.paymentRequest.reference).toBe(cash.body.reference);
    const [pending]=await db.query('SELECT id FROM tpe_payment_requests WHERE reference=?',[cash.body.reference]);
    await request(app.getHttpServer()).post(`/api/payments/${pending.id}/confirm`).set('Cookie',serveur.cookie).send({}).expect(201);
    const [payment]=await db.query('SELECT amount,tip,method FROM payment_records WHERE order_id=?',[guest.body.id]);
    expect([Number(payment.amount),Number(payment.tip),payment.method]).toEqual([12,2.25,'especes']);
  }, 45000);
});
