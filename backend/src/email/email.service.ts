import type { OrderEntity } from '../orders/order.entity.js';
import type { OrderItemEntity } from '../orders/order-item.entity.js';
import { orderMail } from './order-mail.js';
import { Injectable, Logger, type OnModuleInit, type OnModuleDestroy } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import nodemailer, { type Transporter } from 'nodemailer';
import { Repository, type EntityManager } from 'typeorm';
import { TableEntity } from '../tables/table.entity.js';
import { ReservationEntity } from '../reservations/reservation.entity.js';
import { EmailOutboxEntity } from './email-outbox.entity.js';

import { sealMail, openMail, reservationMail, type ReservationMailEvent } from './reservation-mail.js';

@Injectable()
export class EmailService implements OnModuleInit, OnModuleDestroy {
  private timer?: ReturnType<typeof setInterval>;
  private running?: Promise<void>;
  onModuleInit() { this.timer = setInterval(() => this.kick(), 15000); this.timer.unref(); }
  async onModuleDestroy() { if(this.timer) clearInterval(this.timer); await this.running; }
  kick() { if(!this.running && this.transporter) this.running=this.deliverBatch().catch(()=>this.logger.warn("File e-mail indisponible")).finally(()=>{this.running=undefined;}); }
  private readonly logger = new Logger(EmailService.name);
  private readonly transporter: Transporter | null;
  private readonly from: string;

  constructor(
    @InjectRepository(EmailOutboxEntity)
    private readonly outboxRepo: Repository<EmailOutboxEntity>,
  ) {
    this.from = process.env.SMTP_FROM ?? '';
    this.transporter = this.createTransporter();
  }

  async sendVerificationCode(email: string, code: string): Promise<void> {
    if (!this.transporter) throw new Error('SMTP non configuré');
    await this.transporter.sendMail({from: this.from, to: email,
      subject: 'SmartCafé — vérification de votre adresse e-mail',
      text: `Votre code de vérification SmartCafé : ${code}. Valable 10 minutes, une seule utilisation. Si vous n’avez pas demandé ce code, ignorez ce message.`});
  }

  // Enqueue inside the booking transaction; only the worker sends committed rows.
  async enqueue(manager: EntityManager, reservation: ReservationEntity, event: ReservationMailEvent, code?: string) {
    const table=await manager.findOneBy(TableEntity,{id:reservation.tableId});
    const payload=this.transporter ? sealMail(JSON.stringify(reservationMail(reservation,event,table?.tableNumber??null,code))) : null;
    const [clock]=payload?await manager.query('SELECT UTC_TIMESTAMP(3) AS nowUtc'):[{nowUtc:null}];
    await manager.getRepository(EmailOutboxEntity).insert({reservationId:reservation.id,eventType:event,recipient:reservation.email,status:payload?'pending':'disabled',attempts:0,encryptedPayload:payload,nextAttemptAt:clock.nowUtc});
  }

  async enqueueOrder(manager:EntityManager,order:OrderEntity,recipient:string,tableNumber:number,items:OrderItemEntity[],code?:string,customerName?:string){
    const payload=this.transporter?sealMail(JSON.stringify(orderMail(order,tableNumber,items,code,customerName))):null;
    const [clock]=payload?await manager.query('SELECT UTC_TIMESTAMP(3) AS nowUtc'):[{nowUtc:null}];
    await manager.getRepository(EmailOutboxEntity).insert({orderId:order.id,reservationId:null,eventType:'order_created',recipient,status:payload?'pending':'disabled',attempts:0,encryptedPayload:payload,nextAttemptAt:clock.nowUtc});
  }
  private async deliverBatch() {
    // SMTP acceptance may be ambiguous after a crash. Never replay a stale sending
    // row blindly; expire its encrypted payload after 24h for operator review.
    await this.outboxRepo.query("UPDATE email_outbox SET status='failed', attempts=3, encrypted_payload=NULL, last_error='Livraison indeterminee; verifier manuellement' WHERE status='sending' AND encrypted_payload IS NOT NULL AND updated_at < CURRENT_TIMESTAMP-INTERVAL 24 HOUR");
    for(let i=0;i<10;i++) {
      const row=await this.outboxRepo.manager.transaction('READ COMMITTED',async m=>{
        const rows=await m.query(`SELECT id, recipient, encrypted_payload AS payload, attempts, order_id AS orderId FROM email_outbox WHERE status IN ('pending','failed') AND encrypted_payload IS NOT NULL AND attempts<3 AND next_attempt_at<=UTC_TIMESTAMP(3) ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED`);
        const job=rows[0]; if(!job)return null;
        await m.query("UPDATE email_outbox SET status='sending', attempts=attempts+1, next_attempt_at=NULL WHERE id=?",[job.id]); return job as {id:number;recipient:string;payload:string;attempts:number;orderId:number|null};
      });
      if(!row)break;
      let info: {messageId:string};
      try {
        const mail=JSON.parse(openMail(row.payload)) as {subject:string;text:string;html:string};
        info=await this.transporter!.sendMail({from:this.from,to:row.recipient,...mail,messageId:`<smartcafe-${row.orderId?"order":"reservation"}-${row.id}@smartcafe.local>`});
      } catch {
        // Do not persist SMTP exceptions: they can contain the message or its recipient.
        await this.outboxRepo.query("UPDATE email_outbox SET status='failed', last_error='Envoi indisponible', next_attempt_at=IF(attempts<3,DATE_ADD(UTC_TIMESTAMP(3),INTERVAL ? SECOND),NULL), encrypted_payload=IF(attempts<3,encrypted_payload,NULL) WHERE id=?",[60*(row.attempts+1),row.id]);
        continue;
      }
      // If persistence fails after SMTP acceptance, leave sending for operator review;
      // SMTP cannot provide exactly-once delivery and blind retry can duplicate mail.
      await this.outboxRepo.update(row.id,{status:'sent',providerMessageId:info.messageId,sentAt:new Date(),encryptedPayload:null,lastError:null});
    }
  }

  private createTransporter(): Transporter | null {
    const smtpEnabled = process.env.SMTP_ENABLED?.trim().toLowerCase() === 'true';
    if (!smtpEnabled) return null;

    const host = process.env.SMTP_HOST?.trim();
    const port = Number(process.env.SMTP_PORT);
    const user = process.env.SMTP_USER?.trim();
    const password = process.env.SMTP_PASSWORD ?? '';
    const secure = process.env.SMTP_SECURE?.trim().toLowerCase() === 'true';

    if (!host || !Number.isInteger(port) || port <= 0 || !this.from.trim() || (user && !password)) {
      throw new Error(
        'SMTP_ENABLED=true nécessite SMTP_HOST, SMTP_PORT, SMTP_FROM et un couple SMTP_USER/SMTP_PASSWORD complet',
      );
    }

    return nodemailer.createTransport({
      host,
      port,
      secure,
      requireTLS: !secure && process.env.SMTP_ALLOW_INSECURE_LOCAL !== 'true',
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 20000,
      auth: user ? { user, pass: password } : undefined,
    });
  }

}
