import { describe, expect, it } from '@jest/globals';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { createHmac } from 'node:crypto';
import { ReservationsService } from './reservations.service.js';
import { bookingError } from './reservation-policy.js';

describe('ReservationsService', () => {
  const secret = 'test-secret-for-reservations-unit-tests';

  function makeService(overrides: {
    repo?: Record<string, any>;
    dataSource?: Record<string, any>;
  } = {}) {
    process.env.JWT_SECRET = secret;
    const repo = overrides.repo ?? {};
    const dataSource = overrides.dataSource ?? {};
    const emailService = { sendReservationConfirmation: async () => {} } as any;
    const guestVerification = { consume: async () => {} } as any;
    return new ReservationsService(repo as any, dataSource as any, emailService, guestVerification);
  }

  it('rejects reservations in the past (policy & service)', async () => {
    const past = new Date(Date.now() - 3_600_000).toISOString();
    expect(bookingError(new Date(past), 90, new Date(), { open: '08:00', close: '20:00', maxDays: 30, maxDuration: 480 }))
      .toContain('future');

    const svc = makeService();
    await expect(
      svc.create({
        visitorName: 'Amira Ben Salah',
        email: 'amira@example.com',
        phone: '+21622334455',
        startsAt: past,
        partySize: 2,
        tableId: 1,
      }, 10),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects double booking when a table already has an overlapping reservation', async () => {
    const tomorrow = new Date(Date.now() + 86_400_000);
    tomorrow.setUTCHours(10, 0, 0, 0);
    const runner = {
      connect: async () => {},
      startTransaction: async () => {},
      commitTransaction: async () => {},
      rollbackTransaction: async () => {},
      release: async () => {},
      manager: {
        query: async (sql: string) => {
          if (sql.includes('FROM cafe_tables')) return [{ id: 1, status: 'libre', archived: 0, capacity: 4 }];
          if (sql.includes('FROM reservations')) return [{ id: 99 }];
          return [];
        },
      },
    };
    const svc = makeService({
      dataSource: { createQueryRunner: () => runner },
    });

    await expect(
      svc.create({
        visitorName: 'Youssef Trabelsi',
        email: 'youssef@example.com',
        phone: '+21622334455',
        startsAt: tomorrow.toISOString(),
        partySize: 2,
        tableId: 1,
      }, 15),
    ).rejects.toThrow(ConflictException);
  });

  it('finds a guest reservation only with matching public reference and private code', async () => {
    const code = 'ABCD234567';
    const hash = createHmac('sha256', secret).update(code).digest('hex');
    const booking = {
      id: 42,
      reference: 'SC-8F92K7',
      guestClaimHash: hash,
      clientId: null,
      startsAt: new Date(Date.now() + 86_400_000),
      partySize: 2,
      tableId: 3,
      status: 'en_attente',
    };
    const svc = makeService({
      dataSource: {
        transaction: async (fn: (m: any) => Promise<any>) =>
          fn({
            findOne: async (_entity: any, opts: any) =>
              opts?.where?.reference === 'SC-8F92K7' ? booking : null,
          }),
      },
    });

    const found = await svc.findByPublicReference('sc-8f92k7', code);
    expect(found.reference).toBe('SC-8F92K7');
    expect((found as any).email).toBeUndefined();

    await expect(svc.findByPublicReference('SC-8F92K7', 'WRONG12345')).rejects.toThrow(NotFoundException);
  });

  it('allows an authenticated client to look up their own reservation by reference', async () => {
    const svc = makeService({
      repo: {
        findOneBy: async (where: any) =>
          where.reference === 'SC-8F92K7' && where.clientId === 7
            ? {
                id: 1,
                reference: 'SC-8F92K7',
                visitorName: 'Client Test',
                email: 'client@example.com',
                startsAt: new Date(),
                durationMinutes: 90,
                partySize: 2,
                tableId: 1,
                status: 'confirmee',
                clientId: 7,
                createdAt: new Date(),
              }
            : null,
      },
    });

    const found = await svc.findClientByReference(7, 'sc-8f92k7');
    expect(found.reference).toBe('SC-8F92K7');
    await expect(svc.findClientByReference(8, 'SC-8F92K7')).rejects.toThrow(NotFoundException);
  });

  it('expires overdue pending reservations cleanly', async () => {
    let executedSql = '';
    const svc = makeService({
      dataSource: {
        query: async (sql: string) => {
          executedSql = sql;
          return { affectedRows: 2 };
        },
      },
    });

    const expired = await svc.expirePastPendingReservations();
    expect(expired).toBe(2);
    expect(executedSql).toContain("status = 'annulee'");
    expect(executedSql).toContain("status = 'en_attente'");
  });
});
