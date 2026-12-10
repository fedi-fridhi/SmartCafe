import { Test } from '@nestjs/testing';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { randomBytes, randomUUID } from 'node:crypto';
import * as bcrypt from 'bcryptjs';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { EmailService } from '../src/email/email.service.js';
import { ReservationsService } from '../src/reservations/reservations.service.js';

// The global require-test-db.cjs guard and disposable MySQL launcher are mandatory.
// Email delivery is stubbed; SQL, HTTP validation, roles and transactions are real.
it('Guest email proof, manager notification, cancellation, refusal, completion and concurrent expiry preserve history', async () => {
  const tag = randomUUID().slice(0, 8);
  const guestEmail = `guest-${tag}@example.test`;
  const expiredEmail = `expired-${tag}@example.test`;
  const managerEmail = `manager-${tag}@example.test`;
  const clientEmail = `client-${tag}@example.test`;
  const password = 'Password123!';
  const codes = new Map<string,string>();
  const oldSmtp = process.env.SMTP_ENABLED, oldVerification = process.env.EMAIL_VERIFICATION_REQUIRED;
  process.env.SMTP_ENABLED = 'true'; process.env.EMAIL_VERIFICATION_REQUIRED = 'true';
  let app: INestApplication | undefined, db: DataSource | undefined;
  let tableId: number | undefined;
  const userIds: number[] = [];
  try {
    const module = await Test.createTestingModule({imports:[AppModule]})
      .overrideProvider(EmailService).useValue({sendVerificationCode:async(email:string,code:string)=>{codes.set(email,code);},enqueue:async()=>{},kick:()=>{}})
      .compile();
    db=module.get<DataSource>(DataSource); const bookings=module.get(ReservationsService);
    app=module.createNestApplication(); app.use(cookieParser()); app.useGlobalPipes(new ValidationPipe({whitelist:true,forbidNonWhitelisted:true,transform:true}));app.setGlobalPrefix('api');await app.init();
    const http=request(app.getHttpServer());
    const seed=async(email:string,role:'gerant'|'client')=>{
      const user=await db!.query('INSERT INTO users(name,email,password_hash,role,active) VALUES (?,?,?,?,1)',['Reservation Test',email,await bcrypt.hash(password,10),role]);
      const id=Number(user.insertId);userIds.push(id);
      await db!.query('INSERT INTO user_email_verifications(user_id,email,verified_at) VALUES (?,?,UTC_TIMESTAMP(3))',[id,email]);
      const res=await http.post('/api/auth/login').send({email,password}).expect(200);
      return {id,cookie:res.headers['set-cookie'][0].split(';')[0]};
    };
    const manager=await seed(managerEmail,'gerant'), client=await seed(clientEmail,'client');
    tableId=Number((await db.query("INSERT INTO cafe_tables(table_number,capacity,zone,status,cleanliness) VALUES (?,4,'Test','libre','propre')",[20000000+randomBytes(3).readUIntBE(0,3)])).insertId);
    const start=new Date();start.setUTCDate(start.getUTCDate()+2);start.setUTCHours(10,0,0,0);
    const dto={visitorName:'Guest Test',email:guestEmail,phone:'22334455',tableId,partySize:2,startsAt:start.toISOString()};
    await http.post('/api/reservations/guest/email/request').send({email:expiredEmail}).expect(201);
    const expiredCode=codes.get(expiredEmail)!;
    await db.query('UPDATE guest_email_verifications SET code_expires_at=UTC_TIMESTAMP(3)-INTERVAL 1 SECOND WHERE email=?',[expiredEmail]);
    await http.post('/api/reservations/guest/email/verify').send({email:expiredEmail,code:expiredCode}).expect(400);
    await http.post('/api/reservations/guest/email/request').send({email:guestEmail}).expect(201);
    const code=codes.get(guestEmail)!;expect(code).toMatch(/^\d{6}$/);
    await http.post('/api/reservations/guest/email/verify').send({email:guestEmail,code:code==='000000'?'111111':'000000'}).expect(400);
    const {body:{proof}}=await http.post('/api/reservations/guest/email/verify').send({email:guestEmail,code}).expect(201);
    await http.post('/api/reservations').send({...dto,visitorName:'Guest',emailProof:proof}).expect(400);
    // Reserve the slot via a different verified account, then force a Guest rollback.
    const competingDto={visitorName:'Client Test',email:clientEmail,tableId,partySize:2,startsAt:start.toISOString()};
    const {body:competing}=await http.post('/api/reservations').set('Cookie',client.cookie).send(competingDto).expect(201);
    await http.post('/api/reservations').send({...dto,emailProof:proof}).expect(409);
    await http.patch(`/api/client/reservations/${competing.id}/cancel`).set('Cookie',client.cookie).expect(200);
    // Same proof must remain valid: the failed transaction must roll back its consumption.
    const {body:guest}=await http.post('/api/reservations').send({...dto,emailProof:proof}).expect(201);
    expect(guest).toMatchObject({status:'en_attente',tableId});expect(guest.guestCode).toBeTruthy();
    const {body:notes}=await http.get('/api/notifications').set('Cookie',manager.cookie).expect(200);
    expect(notes).toEqual(expect.arrayContaining([expect.objectContaining({eventKey:`reservation.created.${guest.id}`})]));
    const {body:active}=await http.get('/api/reservations').set('Cookie',manager.cookie).expect(200);
    expect(active).toEqual(expect.arrayContaining([expect.objectContaining({id:guest.id})]));
    const clientDto={visitorName:'Client Test',email:clientEmail,tableId,partySize:2,startsAt:start.toISOString()};
    await http.post('/api/reservations').set('Cookie',client.cookie).send(clientDto).expect(409);
    await http.patch(`/api/reservations/${guest.id}/confirm`).set('Cookie',manager.cookie).expect(200);
    await http.post('/api/reservations/guest/cancel').send({reference:guest.reference,code:guest.guestCode}).expect(201);
    const {body:lookup}=await http.post('/api/reservations/guest/reference').send({reference:guest.reference,code:guest.guestCode}).expect(201);
    expect(lookup.status).toBe('annulee');
    const createClient=async()=>(await http.post('/api/reservations').set('Cookie',client.cookie).send(clientDto).expect(201)).body;
    const refused=await createClient();await http.patch(`/api/reservations/${refused.id}/refuse`).set('Cookie',manager.cookie).expect(200);
    const cancelled=await createClient();await http.patch(`/api/client/reservations/${cancelled.id}/cancel`).set('Cookie',client.cookie).expect(200);
    const complete=await createClient();await http.patch(`/api/reservations/${complete.id}/confirm`).set('Cookie',manager.cookie).expect(200);
    await http.patch(`/api/reservations/${complete.id}/complete`).set('Cookie',manager.cookie).expect(200);
    const stale=await createClient();await db.query('UPDATE reservations SET starts_at=NOW()-INTERVAL 1 HOUR WHERE id=?',[stale.id]);
    await Promise.all([bookings.expirePastPendingReservations(),bookings.expirePastPendingReservations()]);
    const [staleRow]=await db.query('SELECT status FROM reservations WHERE id=?',[stale.id]);expect(staleRow.status).toBe('annulee');
    const [expiryCount]=await db.query('SELECT COUNT(*) AS n FROM notifications WHERE event_key=?',[`reservation.expired.${stale.id}`]);expect(Number(expiryCount.n)).toBe(1);
    const {body:remaining}=await http.get('/api/reservations').set('Cookie',manager.cookie).expect(200);
    expect(remaining.filter((r:any)=>r.tableId===tableId)).toHaveLength(0);
    const [history]=await db.query('SELECT COUNT(*) AS n FROM reservations WHERE table_id=?',[tableId]);expect(Number(history.n)).toBe(6);
    const [table]=await db.query('SELECT status,cleanliness FROM cafe_tables WHERE id=?',[tableId]);expect(table).toMatchObject({status:'libre',cleanliness:'propre'});
    const attempts=await Promise.all([http.post('/api/reservations').set('Cookie',client.cookie).send(clientDto),http.post('/api/reservations').set('Cookie',client.cookie).send(clientDto)]);
    expect(attempts.map(r=>r.status).sort()).toEqual([201,409]);
  } finally {
    try {
      if(db){
        if(tableId!==undefined){
          await db.query("DELETE FROM notifications WHERE (event_key LIKE 'reservation.%' OR event_key LIKE 'client.reservation.%') AND resource_id IN (SELECT id FROM reservations WHERE table_id=?)",[tableId]);
          await db.query('DELETE FROM reservations WHERE table_id=?',[tableId]);
          await db.query('DELETE FROM cafe_tables WHERE id=?',[tableId]);
        }
        await db.query('DELETE FROM guest_email_verifications WHERE email IN (?,?)',[guestEmail,expiredEmail]);
        for(const id of userIds){await db.query('DELETE FROM user_email_verifications WHERE user_id=?',[id]);await db.query('DELETE FROM users WHERE id=?',[id]);}
      }
    } finally {
      if(app)await app.close();
      if(oldSmtp===undefined)delete process.env.SMTP_ENABLED;else process.env.SMTP_ENABLED=oldSmtp;
      if(oldVerification===undefined)delete process.env.EMAIL_VERIFICATION_REQUIRED;else process.env.EMAIL_VERIFICATION_REQUIRED=oldVerification;
    }
  }
},30000);
