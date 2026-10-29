import { jest } from '@jest/globals';
import type { Repository } from 'typeorm';
import { EmailOutboxEntity } from './email-outbox.entity.js';
import { EmailService } from './email.service.js';
import { TableEntity } from '../tables/table.entity.js';
import { ReservationEntity } from '../reservations/reservation.entity.js';

describe('EmailService', () => {
  const originalEnvironment = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnvironment };
  });

  it('records a disabled notification without creating an SMTP attempt', async () => {
    process.env.SMTP_ENABLED = 'false';
    const outbox = {
      id: 1,
      reservationId: 7,
      recipient: 'visitor@example.com',
      status: 'pending' as const,
      attempts: 0,
      providerMessageId: null,
      lastError: null,
      sentAt: null,
    };
    const save = jest.fn(async (value: EmailOutboxEntity) => value);
    const outboxRepo = {
      findOneBy: jest.fn(async () => outbox),
      save,
    } as unknown as Repository<EmailOutboxEntity>;
    const tableRepo = {} as Repository<TableEntity>;
    const service = new EmailService(outboxRepo, tableRepo);

    const result = await service.sendReservationConfirmation({
      id: 7,
      reference: 'SC-TEST',
      email: 'visitor@example.com',
    } as ReservationEntity);

    expect(result).toEqual({ status: 'disabled', messageId: null });
    expect(outbox.status).toBe('disabled');
    expect(outbox.attempts).toBe(0);
    expect(outbox.lastError).toBeNull();
    expect(save).toHaveBeenCalledWith(outbox);
  });

  it('rejects enabled SMTP without a complete configuration', () => {
    process.env.SMTP_ENABLED = 'true';
    process.env.SMTP_HOST = 'smtp.example.com';
    process.env.SMTP_PORT = '587';
    process.env.SMTP_FROM = 'SmartCafé <no-reply@example.com>';
    process.env.SMTP_USER = 'smtp-user';
    delete process.env.SMTP_PASSWORD;

    expect(() => new EmailService(
      {} as Repository<EmailOutboxEntity>,
      {} as Repository<TableEntity>,
    )).toThrow('SMTP_ENABLED=true');
  });
});
