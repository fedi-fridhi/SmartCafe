import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import nodemailer, { type Transporter } from 'nodemailer';
import { Repository } from 'typeorm';
import { TableEntity } from '../tables/table.entity.js';
import { ReservationEntity } from '../reservations/reservation.entity.js';
import { EmailOutboxEntity, type EmailOutboxStatus } from './email-outbox.entity.js';

export interface EmailDeliveryResult {
  status: EmailOutboxStatus;
  messageId: string | null;
}

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly transporter: Transporter | null;
  private readonly from: string;

  constructor(
    @InjectRepository(EmailOutboxEntity)
    private readonly outboxRepo: Repository<EmailOutboxEntity>,
    @InjectRepository(TableEntity)
    private readonly tableRepo: Repository<TableEntity>,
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

  async sendReservationConfirmation(reservation: ReservationEntity): Promise<EmailDeliveryResult> {
    let outbox = await this.outboxRepo.findOneBy({ reservationId: reservation.id });
    if (!outbox) {
      try {
        outbox = await this.outboxRepo.save(this.outboxRepo.create({
          reservationId: reservation.id,
          recipient: reservation.email,
          status: 'pending',
          attempts: 0,
          providerMessageId: null,
          lastError: null,
          sentAt: null,
        }));
      } catch (error) {
        outbox = await this.outboxRepo.findOneBy({ reservationId: reservation.id });
        if (!outbox) throw error;
      }
    }

    if (outbox.status === 'sent') {
      return { status: outbox.status, messageId: outbox.providerMessageId };
    }
    if (outbox.status === 'disabled') {
      return { status: outbox.status, messageId: null };
    }

    if (!this.transporter) {
      outbox.status = 'disabled';
      outbox.lastError = null;
      outbox.providerMessageId = null;
      outbox.sentAt = null;
      await this.outboxRepo.save(outbox);
      this.logger.warn(`E-mail de réservation désactivé pour ${reservation.reference}: SMTP_ENABLED=false`);
      return { status: outbox.status, messageId: null };
    }

    outbox.status = 'sending';
    outbox.attempts += 1;
    outbox.lastError = null;
    await this.outboxRepo.save(outbox);

    try {
      const table = await this.tableRepo.findOneBy({ id: reservation.tableId });
      const info = await this.transporter.sendMail({
        from: this.from,
        to: reservation.email,
        subject: `Confirmation de réservation ${reservation.reference}`,
        text: this.buildText(reservation, table?.tableNumber ?? null),
      });
      outbox.status = 'sent';
      outbox.providerMessageId = info.messageId;
      outbox.sentAt = new Date();
      await this.outboxRepo.save(outbox);
      return { status: outbox.status, messageId: outbox.providerMessageId };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Erreur SMTP inconnue';
      outbox.status = 'failed';
      outbox.lastError = message.slice(0, 4000);
      await this.outboxRepo.save(outbox);
      this.logger.error(`Échec de l’e-mail de réservation ${reservation.reference}: ${message}`);
      return { status: outbox.status, messageId: null };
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

  private buildText(reservation: ReservationEntity, tableNumber: number | null): string {
    const date = reservation.startsAt.toLocaleString('fr-TN', {
      dateStyle: 'full',
      timeStyle: 'short',
      timeZone: 'Africa/Tunis',
    });
    const tableLine = tableNumber === null ? '' : `Numéro de table : T${tableNumber}\n`;
    return [
      `Bonjour ${reservation.visitorName},`,
      '',
      'Votre réservation est confirmée.',
      `Référence : ${reservation.reference}`,
      `Date et heure : ${date}`,
      `Nombre de personnes : ${reservation.partySize}`,
      tableLine.trimEnd(),
      '',
      'À bientôt chez SmartCafé.',
    ].filter(Boolean).join('\n');
  }
}
