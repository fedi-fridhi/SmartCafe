import { Test } from '@nestjs/testing';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { DataSource } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import { randomBytes, randomUUID } from 'node:crypto';
import { AppModule } from '../src/app.module.js';

describe('SmartCafé Full HTTP + MySQL End-to-End Journeys', () => {
  let app: INestApplication;
  let db: DataSource;

  const tag = randomUUID().slice(0, 8);
  const password = 'Password123!';
  const createdUserIds: number[] = [];
  const createdTableIds: number[] = [];
  const createdProductIds: string[] = [];
  const createdReservationIds: number[] = [];
  const createdOrderIds: number[] = [];
  const createdComplaintIds: number[] = [];

  async function seedUser(role: 'admin' | 'gerant' | 'barista' | 'serveur' | 'client', suffix: string) {
    const email = `${role}-${suffix}-${tag}@example.test`;
    const hash = await bcrypt.hash(password, 10);
    const res = await db.query(
      'INSERT INTO users (name, email, password_hash, role, active) VALUES (?, ?, ?, ?, 1)',
      [`${role} ${suffix}`, email, hash, role],
    );
    const id = Number(res.insertId);
    createdUserIds.push(id);
    await db.query(
      'INSERT INTO user_email_verifications (user_id, email, verified_at) VALUES (?, ?, UTC_TIMESTAMP(3))',
      [id, email],
    );
    return { id, email };
  }

  async function loginCookie(email: string) {
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email, password })
      .expect(200);
    const cookies = res.headers['set-cookie'];
    expect(cookies).toBeDefined();
    return cookies[0];
  }

  async function installAndIssue(tableId:number,cookie:string,email:string,clientCookie:string) {
    await request(app.getHttpServer()).patch(`/api/tables/${tableId}/status`).set('Cookie',cookie).send({status:'occupee'}).expect(200);
    const pending=await request(app.getHttpServer()).post('/api/orders/table-access/presence').set('Cookie',clientCookie).send({tableId,email,name:'Test client',secret:randomBytes(32).toString('hex')}).expect(201);
    await request(app.getHttpServer()).patch(`/api/orders/table-access/presence/${pending.body.id}`).set('Cookie',cookie).send({accept:true}).expect(200);
    const r=await request(app.getHttpServer()).post('/api/orders/table-access/client').set('Cookie',clientCookie).send({tableId}).expect(201);
    return String(r.headers['set-cookie'][0]).split(';')[0]!;
  }

  beforeAll(async () => {
    if (process.env.DB_DATABASE !== 'smartcafe_e2e' || !['localhost', '127.0.0.1'].includes(process.env.DB_HOST ?? 'localhost')) {
      throw new Error('Base locale de test requise');
    }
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
        if (createdUserIds.length) {
          await db.query(`DELETE FROM notifications WHERE recipient_user_id IN (${createdUserIds.map(() => '?').join(',')})`, createdUserIds);
          await db.query(`DELETE FROM loyalty_transactions WHERE client_id IN (${createdUserIds.map(() => '?').join(',')})`, createdUserIds);
          await db.query(`DELETE FROM loyalty_accounts WHERE client_id IN (${createdUserIds.map(() => '?').join(',')})`, createdUserIds);
        }
        if (createdComplaintIds.length) {
          await db.query(`DELETE FROM complaint_replies WHERE complaint_id IN (${createdComplaintIds.map(() => '?').join(',')})`, createdComplaintIds);
          await db.query(`DELETE FROM complaints WHERE id IN (${createdComplaintIds.map(() => '?').join(',')})`, createdComplaintIds);
        }
        if (createdOrderIds.length) {
          await db.query(`DELETE FROM order_submissions WHERE order_id IN (${createdOrderIds.map(() => '?').join(',')})`, createdOrderIds);
          await db.query(`DELETE FROM payment_records WHERE order_id IN (${createdOrderIds.map(() => '?').join(',')})`, createdOrderIds);
          await db.query(`DELETE FROM order_items WHERE order_id IN (${createdOrderIds.map(() => '?').join(',')})`, createdOrderIds);
          await db.query(`DELETE FROM orders WHERE id IN (${createdOrderIds.map(() => '?').join(',')})`, createdOrderIds);
        }
        if (createdReservationIds.length) {
          await db.query(`DELETE FROM reservations WHERE id IN (${createdReservationIds.map(() => '?').join(',')})`, createdReservationIds);
        }
        if (createdTableIds.length) {
          await db.query(`DELETE FROM table_order_access WHERE table_id IN (${createdTableIds.map(() => '?').join(',')})`, createdTableIds);
          await db.query(`DELETE FROM table_email_access WHERE table_id IN (${createdTableIds.map(() => '?').join(',')})`, createdTableIds);
          await db.query(`DELETE FROM table_occupancy_sessions WHERE table_id IN (${createdTableIds.map(() => '?').join(',')})`, createdTableIds);
          await db.query(`DELETE FROM cafe_tables WHERE id IN (${createdTableIds.map(() => '?').join(',')})`, createdTableIds);
        }
        if (createdProductIds.length) {
          await db.query(`DELETE FROM products WHERE id IN (${createdProductIds.map(() => '?').join(',')})`, createdProductIds);
        }
        if (createdUserIds.length) {
          await db.query(`DELETE FROM user_email_verifications WHERE user_id IN (${createdUserIds.map(() => '?').join(',')})`, createdUserIds);
          await db.query(`DELETE FROM users WHERE id IN (${createdUserIds.map(() => '?').join(',')})`, createdUserIds);
        }
      }
    } finally {
      if (app) await app.close();
    }
  }, 30000);

  it('validates auth, admin, guest/client reservations, barista, serveur, CASH+tip, PDF, table reset, complaints, and profitability over real HTTP + MySQL', async () => {
    const admin = await seedUser('admin', 'a');
    const gerant = await seedUser('gerant', 'g');
    const barista = await seedUser('barista', 'b');
    const serveur = await seedUser('serveur', 's');
    const client = await seedUser('client', 'c');

    const [adminCookie, gerantCookie, baristaCookie, serveurCookie, clientCookie] = await Promise.all([
      loginCookie(admin.email),
      loginCookie(gerant.email),
      loginCookie(barista.email),
      loginCookie(serveur.email),
      loginCookie(client.email),
    ]);

    // 1. Auth: duplicate email with admin rejected (409), role boundary on /admin/users
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ name: 'Duplicate Admin', email: admin.email.toUpperCase(), password })
      .expect(409);

    await request(app.getHttpServer())
      .get('/api/admin/users')
      .set('Cookie', gerantCookie)
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/admin/users')
      .set('Cookie', adminCookie)
      .expect(200);

    // 2. Seed table & product
    const tableNumber = 3000000 + randomBytes(3).readUIntBE(0, 3);
    const tableRes = await db.query(
      "INSERT INTO cafe_tables (table_number, capacity, zone, status, cleanliness) VALUES (?, 4, 'Terrasse', 'libre', 'propre')",
      [tableNumber],
    );
    const tableId = Number(tableRes.insertId);
    createdTableIds.push(tableId);

    const productId = `p-${tag}`;
    await db.query(
      "INSERT INTO products (id, name, description, price, cost_price, category, image, available) VALUES (?, 'Espresso Test', 'Test', 8.00, 2.50, 'cafes', '', 1)",
      [productId],
    );
    createdProductIds.push(productId);

    // 3. Past reservation rejected, valid client reservation + reference lookup + gerant confirm
    await request(app.getHttpServer())
      .post('/api/reservations')
      .set('Cookie', clientCookie)
      .send({
        visitorName: 'Client Test',
        email: client.email,
        startsAt: new Date(Date.now() - 3_600_000).toISOString(),
        partySize: 2,
        tableId,
      })
      .expect(400);

    const slot = new Date();
    slot.setUTCDate(slot.getUTCDate() + 3);
    slot.setUTCHours(10, 0, 0, 0);

    const bookingRes = await request(app.getHttpServer())
      .post('/api/reservations')
      .set('Cookie', clientCookie)
      .send({
        visitorName: 'Client Test',
        email: client.email,
        startsAt: slot.toISOString(),
        partySize: 2,
        tableId,
      })
      .expect(201);
    createdReservationIds.push(bookingRes.body.id);
    expect(bookingRes.body.reference).toMatch(/^SC-/);

    await request(app.getHttpServer())
      .get(`/api/client/reservations/${bookingRes.body.reference}`)
      .set('Cookie', clientCookie)
      .expect(200);

    await request(app.getHttpServer())
      .patch(`/api/reservations/${bookingRes.body.id}/confirm`)
      .set('Cookie', gerantCookie)
      .expect(200);

    // 4. Order -> Barista -> Serveur -> Departure blocked before payment -> CASH + Tip -> PDF -> Departure OK
    const tableCode=await installAndIssue(tableId,serveurCookie,client.email,clientCookie);
    const orderRes = await request(app.getHttpServer())
      .post('/api/orders')
      .set('Cookie', [clientCookie,tableCode])
      .send({ tableId, requestKey:randomUUID(), items: [{ productId, quantity: 2 }] })
      .expect(201);
    const orderId = orderRes.body.id;
    createdOrderIds.push(orderId);
    expect(Number(orderRes.body.total)).toBe(16);

    const baristaNotif = await request(app.getHttpServer())
      .get('/api/barista/notifications/unread-count')
      .set('Cookie', baristaCookie)
      .expect(200);
    expect(baristaNotif.body.count).toBeGreaterThanOrEqual(1);

    for (const status of ['acceptee', 'en_preparation', 'prete']) {
      await request(app.getHttpServer())
        .patch(`/api/orders/${orderId}/status`)
        .set('Cookie', baristaCookie)
        .send({ status })
        .expect(200);
    }

    // Barista cannot mark 'servie'
    await request(app.getHttpServer())
      .patch(`/api/orders/${orderId}/status`)
      .set('Cookie', baristaCookie)
      .send({ status: 'servie' })
      .expect(403);

    // Serveur marks 'servie'
    await request(app.getHttpServer())
      .patch(`/api/orders/${orderId}/status`)
      .set('Cookie', serveurCookie)
      .send({ status: 'servie' })
      .expect(200);

    // Departure blocked while unpaid
    await request(app.getHttpServer())
      .post(`/api/tables/${tableId}/departure`)
      .set('Cookie', serveurCookie)
      .expect(409);

    // Payment CASH + 2.50 DT tip + idempotency key
    const reqKey = randomUUID();
    const payRes = await request(app.getHttpServer())
      .post(`/api/orders/${orderId}/payments`)
      .set('Cookie', serveurCookie)
      .send({ method: 'especes', amount: 16, tip: 2.5, requestKey: reqKey })
      .expect(201);
    expect(payRes.body.status).toBe('payee');
    expect(payRes.body.remaining).toBe(0);

    // Replay with same key returns same receiptId, different key fails (409)
    const replayRes = await request(app.getHttpServer())
      .post(`/api/orders/${orderId}/payments`)
      .set('Cookie', serveurCookie)
      .send({ method: 'especes', amount: 16, tip: 2.5, requestKey: reqKey })
      .expect(201);
    expect(replayRes.body.receiptId).toBe(payRes.body.receiptId);

    await request(app.getHttpServer())
      .post(`/api/orders/${orderId}/payments`)
      .set('Cookie', serveurCookie)
      .send({ method: 'especes', amount: 16, tip: 0, requestKey: randomUUID() })
      .expect(409);

    // Download PDF receipt
    const pdfRes = await request(app.getHttpServer())
      .get(`/api/orders/${orderId}/receipts/${payRes.body.receiptId}/pdf`)
      .set('Cookie', clientCookie)
      .expect(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');

    // Table departure succeeds now & cleans up table
    const depRes = await request(app.getHttpServer())
      .post(`/api/tables/${tableId}/departure`)
      .set('Cookie', serveurCookie)
      .expect(201);
    expect(depRes.body.status).toBe('libre');
    expect(depRes.body.cleanliness).toBe('a_nettoyer');

    // Table cleaning & reuse by a second client without leaking previous client's orders
    await request(app.getHttpServer()).patch(`/api/tables/${tableId}/cleanliness`).set('Cookie', serveurCookie).send({ cleanliness: 'nettoyage_en_cours' }).expect(200);
    await request(app.getHttpServer()).patch(`/api/tables/${tableId}/cleanliness`).set('Cookie', serveurCookie).send({ cleanliness: 'propre' }).expect(200);
    const client2 = await seedUser('client', 'c2');
    const client2Cookie = await loginCookie(client2.email);
    const client2OrdersBefore = await request(app.getHttpServer()).get('/api/client/orders').set('Cookie', client2Cookie).expect(200);
    expect(client2OrdersBefore.body).toEqual([]);
    const tableCode2=await installAndIssue(tableId,serveurCookie,client2.email,client2Cookie);
    const order2Res = await request(app.getHttpServer())
      .post('/api/orders')
      .set('Cookie', [client2Cookie,tableCode2])
      .send({ tableId, requestKey:randomUUID(), items: [{ productId, quantity: 1 }] })
      .expect(201);
    createdOrderIds.push(order2Res.body.id);
    expect(Number(order2Res.body.total)).toBe(8);

    // 5. Complaints & Table profitability
    const compRes = await request(app.getHttpServer())
      .post('/api/complaints')
      .set('Cookie', clientCookie)
      .send({ subject: 'Retard test', description: 'Vérification du flux réclamation', orderId })
      .expect(201);
    createdComplaintIds.push(compRes.body.id);

    await request(app.getHttpServer())
      .patch(`/api/complaints/${compRes.body.id}`)
      .set('Cookie', gerantCookie)
      .send({ status: 'RESOLVED', response: 'Merci pour votre retour.' })
      .expect(200);

    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Tunis' }).format(new Date());
    const perfRes = await request(app.getHttpServer())
      .get(`/api/orders/table-performance?from=${today}&to=${today}`)
      .set('Cookie', gerantCookie)
      .expect(200);
    const row = perfRes.body.find((r: any) => r.tableNumber === tableNumber);
    expect(row).toBeDefined();
    expect(Number(row.revenue)).toBe(16);
    expect(Number(row.tips)).toBe(2.5);
    expect(Number(row.costOfGoods)).toBe(5);
    expect(Number(row.grossProfit)).toBe(11);

    // Independent table locks force both transactions to contend on the product.
    const otherTable = await db.query("INSERT INTO cafe_tables(table_number,capacity,zone) VALUES (?,2,'Test')",[tableNumber+100000000]);
    createdTableIds.push(otherTable.insertId);
    await db.query('UPDATE products SET stock_quantity=1 WHERE id=?',[productId]);
    const otherCode=await installAndIssue(otherTable.insertId,serveurCookie,client2.email,client2Cookie);
    const attempts = await Promise.all([tableId,otherTable.insertId].map(id =>
      request(app.getHttpServer()).post('/api/orders').set('Cookie',[client2Cookie,id===tableId?tableCode2:otherCode])
        .send({tableId:id,requestKey:randomUUID(),items:[{productId,quantity:1}]})));
    for (const attempt of attempts) if (attempt.status===201) createdOrderIds.push(attempt.body.id);
    expect(attempts.map(attempt=>attempt.status).sort()).toEqual([201,409]);
    const [inventory]=await db.query('SELECT stock_quantity FROM products WHERE id=?',[productId]);
    expect(inventory.stock_quantity).toBe(0);
  }, 45000);
});
