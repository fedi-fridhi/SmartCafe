import { Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { DataSource } from 'typeorm';
import { Server as SocketServer } from 'socket.io';
import type { Server } from 'node:http';
import { EmailVerificationService } from '../auth/email-verification.service.js';
import type { JwtPayload } from '../auth/jwt-cookie.guard.js';
import { UserEntity } from '../users/user.entity.js';
import { OrderEntity } from '../orders/order.entity.js';

@Injectable()
export class SocketService implements OnApplicationShutdown {
  private io?: SocketServer;
  private readonly logger = new Logger(SocketService.name);
  private closeRedis?: () => void;
  private closing = false;
  constructor(private jwt: JwtService, private db: DataSource, private verification: EmailVerificationService) {}

  attach(server: Server, origin: (origin: string | undefined, cb: (err: Error | null, allowed?: boolean) => void) => void) {
    const io = new SocketServer(server, {
      path: '/api/socket.io', transports: ['websocket'], cors: { origin, credentials: true },
      allowRequest: (req, cb) => origin(req.headers.origin, (err, allowed) => cb(err?.message ?? null, !!allowed)),
    });
    this.io = io;
    io.use(async (socket, next) => {
      try {
        const token = /(?:^|;\s*)smartcafe_token=([^;]+)/.exec(socket.handshake.headers.cookie ?? '')?.[1];
        if (!token) throw new Error();
        const payload = this.jwt.verify<JwtPayload & {exp:number}>(token);
        const user = await this.db.getRepository(UserEntity).findOneBy({id:payload.sub});
        if (!user?.active || user.email !== payload.email || !await this.verification.isVerified(user)) throw new Error();
        socket.data.rooms = [`user:${user.id}`, `role:${user.role}`];
        socket.data.expires = payload.exp * 1000;
        next();
      } catch { next(new Error('Session invalide')); }
    });
    io.on('connection', socket => {
      void socket.join(socket.data.rooms);
      const timer = setTimeout(() => socket.disconnect(true), Math.max(0, socket.data.expires - Date.now()));
      socket.once('disconnect', () => clearTimeout(timer));
    });
    if (process.env.REDIS_URL) void this.connectRedis(io, process.env.REDIS_URL).catch(()=>this.logger.warn('Adaptateur Redis indisponible'));
  }

  private async connectRedis(io: SocketServer, url: string) {
    // Imported lazily so an unconfigured Redis never starts a reconnect loop or timer.
    const [{ createClient }, { createAdapter }] = await Promise.all([
      import('redis'),
      import('@socket.io/redis-adapter'),
    ]);
    if (this.closing) return;
    const publisher = createClient({ url, disableOfflineQueue:true });
    const subscriber = publisher.duplicate();
    const clients = [publisher, subscriber];
    // Always destroy, even mid-reconnect: an unavailable Redis keeps a deadline timer
    // and reconnect loop alive, which would block process/Jest shutdown.
    this.closeRedis = () => {
      for (const client of clients) {
        try { client.destroy(); } catch { /* already closed */ }
      }
    };
    for (const client of clients) client.on('error', () => this.logger.debug('Redis indisponible'));
    try {
      await Promise.all(clients.map(client => client.connect()));
      if (this.closing) return;
      io.adapter(createAdapter(publisher, subscriber,{key:'smartcafe:'+ (process.env.DB_DATABASE ?? 'smartcafe_db')+':socket.io'}));
      for (const socket of io.sockets.sockets.values()) await socket.join([socket.id, ...socket.data.rooms]);
    } catch { this.logger.warn('Synchronisation Redis indisponible'); }
  }

  async publish(event: string, result: {clientId?:number; orderId?:number}) {
    if (!this.io) return;
    const rooms = ['role:gerant'];
    if (!event.startsWith('complaint.')) rooms.push('role:serveur');
    if (event.startsWith('order.')) rooms.push('role:barista');
    let clientId = result.clientId;
    if (event.startsWith('payment.') && result.orderId) {
      const order = await this.db.getRepository(OrderEntity).findOneBy({id:result.orderId});
      clientId = order?.clientId ?? undefined;
    }
    if (clientId) rooms.push(`user:${clientId}`);
    this.io.to(rooms).emit(event);
    if (event === 'payment.completed') this.io.to(rooms).emit('receipt.created');
    const notificationRooms: string[] = [];
    if (clientId) notificationRooms.push(`user:${clientId}`);
    if (['reservation.created', 'reservation.cancelled', 'complaint.created', 'payment.failed'].includes(event)) {
      notificationRooms.push('role:gerant');
    }
    if (['order.created', 'order.updated'].includes(event)) {
      notificationRooms.push('role:barista');
    }
    if (notificationRooms.length) this.io.to(notificationRooms).emit('notification.created');
  }

  async onApplicationShutdown() {
    this.closing = true;
    await this.io?.close();
    this.closeRedis?.();
  }
}
