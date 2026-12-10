
import { describe, expect, it } from '@jest/globals';
import { ConflictException } from '@nestjs/common';
import { TablesService } from './tables.service.js';

describe('TablesService checkout', () => {
  function setup(pending: object[]) {
    const table = {
      id: 1,
      status: 'occupee',
      archived: false,
      cleanliness: 'propre',
    };

    const manager = {
      findOne: async (_e: any, opts: any) => {
        expect(opts.lock.mode).toBe('pessimistic_write');
        return table;
      },

      query: async (sql: string) => {
        if (
          sql.includes('table_occupancy_sessions') ||
          sql.includes('UPDATE notifications') ||
          sql.includes('DELETE FROM table_order_access') ||
          sql.includes('DELETE FROM table_email_access') ||
          sql.includes('UPDATE table_access_requests')
        ) {
          return [];
        }

        expect(sql).toContain(
          "payment_status NOT IN ('paye','rembourse')",
        );

        return pending;
      },

      insert: async () => {},
      save: async (_e: any, v: any) => v,
    };

    return new TablesService({
      manager: {
        transaction: async (fn: any) => fn(manager),
      },
    } as any);
  }

  it('does not free a table with a running or unpaid order', async () => {
    await expect(
      setup([{ id: 1 }]).checkoutTable(1),
    ).rejects.toThrow(ConflictException);
  });

  it('requires cleaning after a valid departure', async () => {
    expect(await setup([]).checkoutTable(1)).toMatchObject({
      status: 'libre',
      cleanliness: 'a_nettoyer',
    });
  });
});
