import { Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { DataSource } from 'typeorm';
import { Server as SocketServer } from 'socket.io';
import type { Server } from 'node:http';
import { EmailVerificationService } from '../auth/email-verification.service.js';
import { socketClientIp } from '../auth/request-origin.js';
import { currentSocketUser } from './live-auth.js';
import { loadGuestSession, guestCookie } from '../auth/guest-session.js';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { normalizeGuestCode } from '../shared/guest-code.js';
import { checkSharedGuestAttempts } from '../shared/guest-rate-limit.js';
import { ReservationEntity } from '../reservations/reservation.entity.js';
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
        if (socket.handshake.auth?.kind === 'public-availability') {
          await checkSharedGuestAttempts('public-availability-socket', socketClientIp(socket.handshake.address,socket.handshake.headers['x-forwarded-for'],Number(process.env.TRUST_PROXY_HOPS??0)),120);
          socket.data.rooms=['public:availability']; socket.data.publicAvailability=true; socket.data.expires=Date.now()+60*60*1000; return next();
        }
        const token = /(?:^|;\s*)smartcafe_token=([^;]+)/.exec(socket.handshake.headers.cookie ?? '')?.[1];
        if (!token) {
          const auth = socket.handshake.auth;
          await checkSharedGuestAttempts('guest-socket',socketClientIp(socket.handshake.address,socket.handshake.headers['x-forwarded-for'],Number(process.env.TRUST_PROXY_HOPS??0)),30);
          if(auth.kind==='approval'){
            const cookie=/(?:^|;\s*)smartcafe_guest_approval_session=([^;]+)/.exec(socket.handshake.headers.cookie??'')?.[1];
            const scope=await loadGuestSession(this.db,{cookies:{[guestCookie('approval')]:cookie}},'approval');
            if(!scope||!Number.isSafeInteger(scope.id)||scope.id!==auth.id)throw new Error();
            const [row]=await this.db.query('SELECT id FROM order_approvals WHERE id=? AND client_id IS NULL AND staff_id IS NULL',[scope.id]);if(!row)throw new Error();
            socket.data.rooms=[`guest:approval:${scope.id}`];socket.data.approvalCookie=cookie;socket.data.expires=Date.now()+60*60*1000;return next();
          }
          const code = typeof auth.code === 'string' && auth.code.length<=128 ? normalizeGuestCode(auth.code) : '';
          if (!code) throw new Error();
          if (auth.kind==='reservation' && /^[A-HJ-NP-Z2-9]{10}$/.test(code) && typeof auth.reference==='string' && /^SC-[A-Z0-9]{6,16}$/.test(auth.reference)) {
            const r=await this.db.getRepository(ReservationEntity).findOneBy({reference:auth.reference});
            const secret=process.env.JWT_SECRET;
            if(!secret || !r || r.clientId!==null || !r.guestClaimHash || !/^[a-f0-9]{64}$/.test(r.guestClaimHash))throw new Error();
            const hash=createHmac('sha256',secret).update(code).digest();
            if(!timingSafeEqual(Buffer.from(r.guestClaimHash,'hex'),hash))throw new Error();
            socket.data.rooms=[`guest:reservation:${r.reference}`]; socket.data.guestBooking={reference:r.reference,hash:r.guestClaimHash};
          } else if(auth.kind==='order' && (/^[A-HJ-NP-Z2-9]{10}$/.test(code)||/^[A-F0-9]{64}$/.test(code)) && typeof auth.name==='string' && auth.name.length<=100) {
            const hash=createHash('sha256').update(code).digest('hex');
            const o=await this.db.getRepository(OrderEntity).createQueryBuilder('o').addSelect('o.guestTrackingHash').where('o.guestTrackingHash=:hash',{hash}).andWhere('o.clientId IS NULL').getOne();
            const name=auth.name.trim().replace(/\s+/g,' ').toLocaleLowerCase('fr');
            if(!o || name.length<2 || (o.guestName?o.guestName.trim().replace(/\s+/g,' ').toLocaleLowerCase('fr')!==name:code.length!==64))throw new Error();
            socket.data.rooms=[`guest:order:${o.id}`]; socket.data.guestOrder={hash,name};
          } else throw new Error();
          socket.data.expires=Date.now()+60*60*1000;
          return next();
        }
        const user=await currentSocketUser(this.db,this.jwt,this.verification,token);
        socket.data.authToken=token;
        socket.data.identity=user;
        socket.data.rooms = [`user:${user.id}`, `role:${user.role}`, 'public:availability'];
        socket.data.expires = user.expires;
        next();
      } catch { next(new Error('Session invalide')); }
    });
    io.on('connection', socket => {
      void socket.join(socket.data.rooms);
      const timer = setTimeout(() => socket.disconnect(true), Math.max(0, socket.data.expires - Date.now()));
      // A bounded periodic check also covers changes made on another instance.
      // Only authorization metadata is retained; no private event payloads are emitted.
      let checking=false;
      const recheck=socket.data.publicAvailability ? undefined : setInterval(async()=>{
        if(checking)return; checking=true;
        try {
          let ok=false;
          if(socket.data.authToken){
            const user=await currentSocketUser(this.db,this.jwt,this.verification,socket.data.authToken);
            ok=user.id===socket.data.identity.id&&user.role===socket.data.identity.role&&user.email===socket.data.identity.email;
          }else if(socket.data.approvalCookie){
            const scope=await loadGuestSession(this.db,{cookies:{[guestCookie('approval')]:socket.data.approvalCookie}},'approval');
            ok=!!scope&&socket.data.rooms.includes(`guest:approval:${scope.id}`)&&!!(await this.db.query('SELECT id FROM order_approvals WHERE id=? AND client_id IS NULL AND staff_id IS NULL',[scope.id]))[0];
          }else if(socket.data.guestBooking){
            const {reference,hash}=socket.data.guestBooking;
            const booking=await this.db.getRepository(ReservationEntity).findOneBy({reference});
            ok=!!booking&&booking.clientId===null&&booking.guestClaimHash===hash;
          }else if(socket.data.guestOrder){
            const {hash,name}=socket.data.guestOrder;
            const order=await this.db.getRepository(OrderEntity).createQueryBuilder('o').addSelect('o.guestTrackingHash').where('o.guestTrackingHash=:hash',{hash}).andWhere('o.clientId IS NULL').getOne();
            ok=!!order&&(!order.guestName||order.guestName.trim().replace(/\s+/g,' ').toLocaleLowerCase('fr')===name);
          }
          if(!ok)socket.disconnect(true);
        }catch{socket.disconnect(true);}finally{checking=false;}
      },15000);
      socket.once('disconnect', () => {clearTimeout(timer);if(recheck)clearInterval(recheck);});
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

  async publish(event: string, result: {clientId?:number|null; orderId?:number; id?:number; reference?:string; reservationId?:number|null}) {
    if (!this.io) return;
    if (/^(table|reservation|order)\./.test(event)) this.io.to('public:availability').emit('table.availability.changed');
    if (event==='product.updated') this.io.to('public:availability').emit('product.updated');
    const rooms = ['role:gerant'];
    if (!event.startsWith('complaint.')) rooms.push('role:serveur');
    if (event.startsWith('order.')) rooms.push('role:barista');
    let clientId = result.clientId;
    if (event.startsWith('payment.') && result.orderId) {
      const order = await this.db.getRepository(OrderEntity).findOneBy({id:result.orderId});
      clientId = order?.clientId ?? undefined;
    }
    if (clientId) rooms.push(`user:${clientId}`);
    if (event.startsWith('reservation.') && result.reference && result.clientId == null) rooms.push(`guest:reservation:${result.reference}`);
    if ((event.startsWith('order.') || event.startsWith('payment.')) && (result.orderId || result.id)) {
      const order=await this.db.getRepository(OrderEntity).findOneBy({id:(result.orderId || result.id)!});
      if(order?.clientId===null) rooms.push(`guest:order:${order.id}`);
    }
    if(event==='complaint.replied' && result.clientId==null) {
      if(result.reservationId){const booking=await this.db.getRepository(ReservationEntity).findOneBy({id:result.reservationId});if(booking?.clientId===null)rooms.push(`guest:reservation:${booking.reference}`);}
      if(result.orderId){const order=await this.db.getRepository(OrderEntity).findOneBy({id:result.orderId});if(order?.clientId===null)rooms.push(`guest:order:${order.id}`);}
    }
    this.io.to(rooms).emit(event);
    if (event === 'payment.completed') this.io.to(rooms).emit('receipt.created');
    const notificationRooms: string[] = [];
    if (clientId) notificationRooms.push(`user:${clientId}`);
    if (['reservation.created', 'reservation.cancelled', 'complaint.created', 'payment.failed','order.created'].includes(event)) {
      notificationRooms.push('role:gerant');
    }
    if (['order.created', 'order.updated'].includes(event)) {
      notificationRooms.push('role:barista');
    }
    if ([
  'order.created',
  'order.ready',
  'payment.requested',
  'payment.completed',
  'reservation.accepted',
  'table.status.updated'
].includes(event)) {
  notificationRooms.push('role:serveur');
}
    if (notificationRooms.length) this.io.to(notificationRooms).emit('notification.created');
  }

  notifyAvailability() { this.io?.to('public:availability').emit('table.availability.changed'); }
  notifyRooms(rooms: string[], event = 'notification.created') { if(rooms.length)this.io?.to(rooms).emit(event); }
  async onApplicationShutdown() {
    this.closing = true;
    await this.io?.close();
    this.closeRedis?.();
  }
}
