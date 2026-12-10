import { describe, expect, it, afterAll, beforeAll } from '@jest/globals';
import { createServer, type Server } from 'node:http';
import { JwtService } from '@nestjs/jwt';
import { io as ioClient, type Socket } from 'socket.io-client';
import { SocketService } from '../src/live/socket.service.js';

describe('Socket.IO multi-client real-time integration', () => {
  let httpServer: Server;
  let socketService: SocketService;
  let port: number;
  const activeSockets: Socket[] = [];
  const jwt = new JwtService({ secret: 'e2e-socket-secret-key-1234567890' });

  const users = new Map<number, { id: number; email: string; role: string; active: boolean }>([
    [1, { id: 1, email: 'gerant@smartcafe.test', role: 'gerant', active: true }],
    [2, { id: 2, email: 'barista@smartcafe.test', role: 'barista', active: true }],
    [3, { id: 3, email: 'client1@smartcafe.test', role: 'client', active: true }],
    [4, { id: 4, email: 'client2@smartcafe.test', role: 'client', active: true }],
  ]);

  function connectAs(userId: number): Promise<Socket> {
    const user = users.get(userId)!;
    const token = jwt.sign({ sub: user.id, email: user.email, role: user.role }, { expiresIn: '1h' });
    return new Promise((resolve, reject) => {
      const socket = ioClient(`http://127.0.0.1:${port}`, {
        path: '/api/socket.io',
        transports: ['websocket'],
        extraHeaders: { cookie: `smartcafe_token=${token}` },
      });
      activeSockets.push(socket);
      socket.once('connect', () => resolve(socket));
      socket.once('connect_error', reject);
    });
  }

  beforeAll(async () => {
    httpServer = createServer();
    const fakeDb = {
      getRepository: (entity: { name?: string }) => ({
        findOneBy: async (where: { id: number }) => {
          if (entity?.name === 'OrderEntity') return { id: 55, clientId: 3 };
          return users.get(where.id) ?? null;
        },
      }),
    };
    const fakeVerification = { isVerified: async () => true };
    socketService = new SocketService(jwt, fakeDb as any, fakeVerification as any);
    socketService.attach(httpServer, (_origin, cb) => cb(null, true));

    await new Promise<void>((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
    const addr = httpServer.address();
    port = typeof addr === 'object' && addr ? addr.port : 0;
  });

  afterAll(async () => {
    for (const s of activeSockets) s.disconnect();
    await socketService.onApplicationShutdown();
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
  });

  it('rejects unauthenticated connections', async () => {
    await expect(
      new Promise((resolve, reject) => {
        const s = ioClient(`http://127.0.0.1:${port}`, {
          path: '/api/socket.io',
          transports: ['websocket'],
        });
        s.once('connect', () => { s.disconnect(); resolve('connected'); });
        s.once('connect_error', (err) => { s.disconnect(); reject(err); });
      }),
    ).rejects.toThrow('Session invalide');
  });

  it('routes order.created, payment.completed, receipt.created and complaint.created to authorized rooms only', async () => {
    const [gerant, barista, client1, client2] = await Promise.all([
      connectAs(1),
      connectAs(2),
      connectAs(3),
      connectAs(4),
    ]);

    const received = {
      gerant: [] as string[],
      barista: [] as string[],
      client1: [] as string[],
      client2: [] as string[],
    };
    gerant.onAny((ev) => received.gerant.push(ev));
    barista.onAny((ev) => received.barista.push(ev));
    client1.onAny((ev) => received.client1.push(ev));
    client2.onAny((ev) => received.client2.push(ev));

    await socketService.publish('order.created', { clientId: 3 });
    await socketService.publish('payment.completed', { orderId: 55 });
    await socketService.publish('complaint.created', { clientId: 3 });

    await new Promise((r) => setTimeout(r, 150));

    expect(received.barista).toContain('order.created');
    expect(received.barista).toContain('notification.created');
    expect(received.barista).not.toContain('complaint.created');
    expect(received.barista).not.toContain('payment.completed');

    expect(received.client1).toContain('order.created');
    expect(received.client1).toContain('payment.completed');
    expect(received.client1).toContain('receipt.created');
    expect(received.client1).toContain('notification.created');

    // client2 must NEVER receive client1's events
    expect(received.client2).toEqual([]);

    expect(received.gerant).toContain('order.created');
    expect(received.gerant).toContain('payment.completed');
    expect(received.gerant).toContain('complaint.created');
    expect(received.gerant).toContain('notification.created');

    gerant.disconnect();
    barista.disconnect();
    client1.disconnect();
    client2.disconnect();
  });
});
