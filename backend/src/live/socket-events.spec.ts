import { describe, expect, it } from '@jest/globals';
import { mutationEvent } from './socket-events.js';
import { SocketService } from './socket.service.js';

describe('mutationEvent — paiements TPE', () => {
  it('publishes payment.requested when client or server initiates a TPE/CASH payment', () => {
    expect(mutationEvent('POST', '/api/payments/request', 'PENDING')).toBe('payment.requested');
  });

  it('publishes payment.completed when authorized staff confirms a TPE/CASH payment', () => {
    expect(mutationEvent('POST', '/api/payments/42/confirm', 'COMPLETED')).toBe('payment.completed');
  });

  it('publishes payment.failed or payment.cancelled when staff rejects or cancels', () => {
    expect(mutationEvent('POST', '/api/payments/42/fail', 'FAILED')).toBe('payment.failed');
    expect(mutationEvent('POST', '/api/payments/42/fail', 'CANCELLED')).toBe('payment.cancelled');
  });

  it('does not refresh clients for unrelated GET requests', () => {
    expect(mutationEvent('GET', '/api/orders/42/receipt', 'paye')).toBeUndefined();
  });
});

describe('SocketService.publish — room isolation and notifications', () => {
  it('emits receipt.created and notification.created only to authorized rooms', async () => {
    const emitted: Array<{ rooms: string | string[]; event: string }> = [];
    const svc = new SocketService(
      {} as any,
      { getRepository: () => ({ findOneBy: async () => ({ id: 10, clientId: 77 }) }) } as any,
      {} as any,
    );
    (svc as any).io = {
      to: (rooms: string | string[]) => ({
        emit: (event: string) => emitted.push({ rooms, event }),
      }),
    };

    await svc.publish('payment.completed', { orderId: 10 });
    expect(emitted).toContainEqual({ rooms: ['role:gerant', 'role:serveur', 'user:77'], event: 'payment.completed' });
    expect(emitted).toContainEqual({ rooms: ['role:gerant', 'role:serveur', 'user:77'], event: 'receipt.created' });
    expect(emitted).toContainEqual({ rooms: ['user:77', 'role:serveur'], event: 'notification.created' });

    emitted.length = 0;
    await svc.publish('order.created', { clientId: 77 });
    expect(emitted).toContainEqual({ rooms: ['role:gerant', 'role:serveur', 'role:barista', 'user:77'], event: 'order.created' });
    expect(emitted).toContainEqual({ rooms: ['user:77', 'role:gerant', 'role:barista', 'role:serveur'], event: 'notification.created' });
  });
});
