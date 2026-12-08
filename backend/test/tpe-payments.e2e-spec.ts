import { Test } from '@nestjs/testing';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { DataSource } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import { randomBytes, randomUUID } from 'node:crypto';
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

  async function seedUser(role: 'serveur' | 'client', suffix: string) {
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
    return { id, cookie: login.headers['set-cookie'][0] };
  }

  beforeAll(async () => {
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
          await db.query(`DELETE FROM payment_records WHERE order_id IN (${orderIds.map(() => '?').join(',')})`, orderIds);
          await db.query(`DELETE FROM order_items WHERE order_id IN (${orderIds.map(() => '?').join(',')})`, orderIds);
          await db.query(`DELETE FROM orders WHERE id IN (${orderIds.map(() => '?').join(',')})`, orderIds);
        }
        if (tableIds.length) {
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

    const tableNumber = 4000000 + randomBytes(3).readUIntBE(0, 3);
    const tableId = Number((await db.query("INSERT INTO cafe_tables (table_number, capacity, zone, status, cleanliness) VALUES (?, 4, 'Salle', 'libre', 'propre')", [tableNumber])).insertId);
    tableIds.push(tableId);

    const productId = `t${tag.slice(0, 8)}`;
    await db.query("INSERT INTO products (id, name, description, price, cost_price, category, image, available) VALUES (?, 'Latte TPE', 'Test', 12.00, 4.00, 'cafes', '', 1)", [productId]);
    productIds.push(productId);

    const orderRes = await request(app.getHttpServer())
      .post('/api/orders')
      .set('Cookie', client.cookie)
      .send({ tableId, items: [{ productId, quantity: 1 }] })
      .expect(201);
    const orderId = orderRes.body.id;
    orderIds.push(orderId);

    for (const status of ['acceptee', 'en_preparation', 'prete', 'servie']) {
      await request(app.getHttpServer()).patch(`/api/orders/${orderId}/status`).set('Cookie', serveur.cookie).send({ status }).expect(200);
    }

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
    expect(Number(loyalty[0]?.balance ?? 0)).toBeGreaterThan(0);

    const dep = await request(app.getHttpServer()).post(`/api/tables/${tableId}/departure`).set('Cookie', serveur.cookie).expect(201);
    expect(dep.body.status).toBe('libre');
  }, 45000);
});
