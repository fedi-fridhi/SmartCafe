import { EmailService } from './email.service.js';
import { sealMail, openMail, reservationMail } from './reservation-mail.js';
import type { ReservationEntity } from '../reservations/reservation.entity.js';
const booking={id:7,reference:'SC-TEST1234',email:'visitor@example.test',visitorName:'<Client Test>',startsAt:new Date('2026-12-09T10:00:00Z'),tableId:2,partySize:2} as ReservationEntity;
describe('Reservation mail',()=>{
 const original={...process.env};afterEach(()=>{process.env={...original};});
 it('queues disabled mail without secret or SMTP attempt',async()=>{process.env.SMTP_ENABLED='false';const rows:any[]=[];const service=new EmailService({} as any);await service.enqueue({findOneBy:async()=>({tableNumber:2}),getRepository:()=>({insert:async(v:any)=>rows.push(v)})} as any,booking,'en_attente','ABCD234567');expect(rows[0]).toMatchObject({eventType:'en_attente',status:'disabled',attempts:0,encryptedPayload:null});});
 it('escapes HTML and includes the private code only in the initial mail',()=>{const first=reservationMail(booking,'en_attente',2,'ABCD234567');expect(first.text).toContain('Code privé : ABCD234567');expect(first.html).not.toContain('<Client Test>');expect(reservationMail(booking,'confirmee',2,'ABCD234567').text).not.toContain('ABCD234567');});
 it('authenticates ciphertext and refuses modification',()=>{process.env.MAIL_OUTBOX_SECRET='test-only';const data=sealMail('Code privé ABCD234567');expect(data).not.toContain('ABCD234567');expect(openMail(data)).toBe('Code privé ABCD234567');const buf=Buffer.from(data,'base64');buf[15]^=1;expect(()=>openMail(buf.toString('base64'))).toThrow();});
 it('rejects incomplete SMTP configuration',()=>{process.env.SMTP_ENABLED='true';process.env.SMTP_HOST='smtp.example.test';process.env.SMTP_PORT='587';process.env.SMTP_FROM='test@example.test';process.env.SMTP_USER='test';delete process.env.SMTP_PASSWORD;expect(()=>new EmailService({} as any)).toThrow('SMTP_ENABLED=true');});
});
