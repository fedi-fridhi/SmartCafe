import { describe, expect, it } from '@jest/globals';
import { NotFoundException } from '@nestjs/common';
import { OrdersService } from './orders.service.js';

describe('OrdersService — confidentialité des justificatifs', () => {
  it('refuse l’accès au reçu d’un autre client', async () => {
    const ordersRepository = { findOneBy: async () => ({ id: 5, clientId: 8 }) };
    const service = new OrdersService(ordersRepository as any, {} as any, {} as any, {} as any);
    await expect(service.getReceipt(5, 9, 'client')).rejects.toThrow(NotFoundException);
  });
  it('refuse l’accès au reçu d’une commande inconnue', async () => {
    const ordersRepository = { findOneBy: async () => null };
    const service = new OrdersService(ordersRepository as any, {} as any, {} as any, {} as any);
    await expect(service.getReceipt(9999, 9, 'gerant')).rejects.toThrow(NotFoundException);
  });
});
