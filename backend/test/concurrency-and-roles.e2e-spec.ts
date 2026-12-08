import { Test } from '@nestjs/testing';
import { ConflictException, ForbiddenException } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { DataSource } from 'typeorm';
import { randomBytes, randomUUID } from 'node:crypto';
import { AppModule } from '../src/app.module.js';
import { ReservationsService } from '../src/reservations/reservations.service.js';
import { RolesGuard } from '../src/auth/roles.guard.js';

describe('MySQL Concurrency & Role Authorization (E2E)', () => {
  it('prevents double booking under two concurrent MySQL requests on the same table and slot', async () => {
    if (!['localhost', '127.0.0.1'].includes(process.env.DB_HOST ?? 'localhost')) {
      throw new Error('Base locale de test requise');
    }
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const db = module.get(DataSource);
    const bookings = module.get(ReservationsService);

    const tag = randomUUID().slice(0, 8);
    const tableNumber = 2000000 + randomBytes(3).readUIntBE(0, 3);
    const userRes = await db.query(
      'INSERT INTO users(name,email,password_hash,role) VALUES (?,?,?,?)',
      [`Conc ${tag}`, `conc-${tag}@example.test`, 'inactif', 'client'],
    );
    const clientId = Number(userRes.insertId);
    const tableRes = await db.query(
      "INSERT INTO cafe_tables(table_number,capacity,zone) VALUES (?,4,'Test')",
      [tableNumber],
    );
    const tableId = Number(tableRes.insertId);

    const start = new Date();
    start.setUTCDate(start.getUTCDate() + 2);
    start.setUTCHours(11, 0, 0, 0);

    try {
      const dto = {
        visitorName: 'Client Concurrency',
        email: `conc-${tag}@example.test`,
        partySize: 2,
        tableId,
        startsAt: start.toISOString(),
      };
      const results = await Promise.allSettled([
        bookings.create(dto, clientId),
        bookings.create(dto, clientId),
      ]);

      const fulfilled = results.filter((r) => r.status === 'fulfilled');
      const rejected = results.filter((r) => r.status === 'rejected') as PromiseRejectedResult[];

      expect(fulfilled).toHaveLength(1);
      expect(rejected).toHaveLength(1);
      expect(rejected[0].reason).toBeInstanceOf(ConflictException);
    } finally {
      await db.query('DELETE FROM notifications WHERE resource_id IN (SELECT id FROM reservations WHERE table_id = ?)', [tableId]);
      await db.query('DELETE FROM reservations WHERE table_id = ?', [tableId]);
      await db.query('DELETE FROM cafe_tables WHERE id = ?', [tableId]);
      await db.query('DELETE FROM users WHERE id = ?', [clientId]);
      await module.close();
    }
  }, 30000);

  it('enforces strict role boundaries via RolesGuard', () => {
    const reflector = {
      getAllAndOverride: (_key: string, targets: Array<{ roles?: string[] }>) => targets[0]?.roles,
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);

    const check = (allowedRoles: string[], userRole: string) => {
      const ctx = {
        getHandler: () => ({ roles: allowedRoles }),
        getClass: () => ({}),
        switchToHttp: () => ({ getRequest: () => ({ user: { role: userRole } }) }),
      } as unknown as ExecutionContext;
      return guard.canActivate(ctx);
    };

    expect(check(['admin'], 'admin')).toBe(true);
    expect(() => check(['admin'], 'gerant')).toThrow(ForbiddenException);
    expect(() => check(['gerant'], 'barista')).toThrow(ForbiddenException);
    expect(() => check(['barista'], 'client')).toThrow(ForbiddenException);
    expect(check(['gerant', 'serveur', 'barista'], 'barista')).toBe(true);
  });
});
