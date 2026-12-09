import { BadRequestException, ConflictException, Injectable, NotFoundException, Optional, Logger, type OnModuleInit, type OnModuleDestroy } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { createGuestCode, normalizeGuestCode } from '../shared/guest-code.js';
import { DataSource, In, MoreThan, Repository } from 'typeorm';
import { TableEntity } from '../tables/table.entity.js';
import { CreateReservationDto } from './dto/create-reservation.dto.js';
import { UpdateReservationDto } from './dto/update-reservation.dto.js';
import { ReservationEntity, type ReservationStatus } from './reservation.entity.js';
import type { ReservationProfile } from './reservation.types.js';
import { EmailService } from '../email/email.service.js';
import { NotificationEntity } from '../notifications/notification.entity.js';
import { GuestVerificationService } from './guest-verification.service.js';
import { bookingError, policyFromEnv, normalizePhone, validPhone } from './reservation-policy.js';
import { normalizeEmail } from '../shared/security-utils.js';
import { LiveService } from '../live/live.service.js';
import { SocketService } from '../live/socket.service.js';

const BLOCKING_STATUSES: ReservationStatus[] = ['en_attente', 'confirmee'];
const EXPIRY_BATCH_SIZE = 100;

function defaultDurationMinutes(): number {
  const configured = Number(process.env.RESERVATION_DURATION_MINUTES ?? 90);
  return Number.isInteger(configured) && configured > 0 ? configured : 90;
}

function toProfile(entity: ReservationEntity): ReservationProfile {
  return {
    id: entity.id,
    reference: entity.reference,
    visitorName: entity.visitorName,
    email: entity.email,
    startsAt: entity.startsAt,
    durationMinutes: entity.durationMinutes,
    partySize: entity.partySize,
    tableId: entity.tableId,
    status: entity.status,
    clientId: entity.clientId,
    createdAt: entity.createdAt,
  };
}

@Injectable()
export class ReservationsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ReservationsService.name);
  private expiryTimer?: ReturnType<typeof setInterval>;
  private expiryRun?: Promise<number>;
  constructor(
    @InjectRepository(ReservationEntity)
    private readonly repo: Repository<ReservationEntity>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly emailService: EmailService,
    private readonly guestVerification: GuestVerificationService,
    @Optional() private readonly live?: LiveService,
    @Optional() private readonly sockets?: SocketService,
  ) {}

  onModuleInit(): void {
    // Reuse the existing expiry operation; no destructive parallel cleanup job.
    const tick = () => { void this.expirePastPendingReservations().catch(() => this.logger.warn('Expiration des réservations indisponible')); };
    this.expiryTimer = setInterval(tick, 30_000);
    this.expiryTimer.unref();
  }

  async onModuleDestroy(): Promise<void> {
    if (this.expiryTimer) clearInterval(this.expiryTimer);
    await this.expiryRun?.catch(() => undefined);
  }

  expirePastPendingReservations(): Promise<number> {
    if (this.expiryRun) return this.expiryRun;
    this.expiryRun = this.expirePendingBatch().finally(() => { this.expiryRun = undefined; });
    return this.expiryRun;
  }

  private async expirePendingBatch(): Promise<number> {
    // Confirmation is already forbidden once starts_at is reached. A pending
    // booking must not continue blocking its slot after that point.
    // SKIP LOCKED lets multiple EC2 instances process distinct batches safely.
    const expired = await this.dataSource.transaction('READ COMMITTED', async manager => {
      const rows: Array<{id: number; reference: string; clientId: number | null}> = await manager.query(
        `SELECT id, reference, client_id AS clientId FROM reservations
         WHERE status = 'en_attente' AND starts_at <= ?
         ORDER BY starts_at, id LIMIT ${EXPIRY_BATCH_SIZE} FOR UPDATE SKIP LOCKED`, [new Date()]);
      if (!rows.length) return rows;
      await manager.query(`UPDATE reservations SET status = 'annulee'
        WHERE status = 'en_attente' AND id IN (${rows.map(() => '?').join(',')})`, rows.map(row => row.id));
      const notifications = rows.flatMap(row => [
        { eventKey: `reservation.expired.${row.id}`, kind: 'reservation_annulee',
          title: 'Réservation expirée', message: `Réservation ${row.reference} expirée sans confirmation.`,
          resourceId: row.id, recipientUserId: null, recipientRole: null, readAt: null },
        ...(row.clientId === null ? [] : [{ eventKey: `client.reservation.expired.${row.id}`, kind: 'reservation_status',
          title: 'Réservation expirée', message: `Votre réservation ${row.reference} a expiré sans confirmation.`,
          resourceId: row.id, recipientUserId: row.clientId, recipientRole: null, readAt: null }]),
      ]);
      await manager.getRepository(NotificationEntity).upsert(notifications, ['eventKey']);
      const bookings=await manager.find(ReservationEntity,{where:{id:In(rows.map(r=>r.id))}});
      for(const booking of bookings)await this.emailService.enqueue(manager,booking,'annulee');
      return rows;
    });
    // Logical archive: terminal rows remain available to reports, complaints,
    // outbox and private reference lookups, but never block another booking.
    // Table occupancy and cleanliness are deliberately not changed here.
    if (expired.length) {
      this.emailService.kick();
      this.live?.changed();
      for (const row of expired) {
        try { await this.sockets?.publish('reservation.cancelled', {clientId:row.clientId,reference:row.reference}); }
        catch { this.logger.warn('Signal d’expiration indisponible'); }
      }
    }
    return expired.length;
  }

  async findAll(): Promise<ReservationProfile[]> {
    await this.expirePastPendingReservations();
    const rows = await this.repo.find({ where: [{ status: 'confirmee' }, { status: 'en_attente', startsAt: MoreThan(new Date()) }], order: { startsAt: 'ASC', createdAt: 'ASC' } });
    return rows.map(toProfile);
  }

  async findForClient(clientId: number): Promise<ReservationProfile[]> {
    await this.expirePastPendingReservations();
    const rows = await this.repo.find({ where: { clientId }, order: { startsAt: 'ASC', createdAt: 'ASC' } });
    return rows.map(toProfile);
  }

  async findClientByReference(clientId: number, reference: string): Promise<ReservationProfile> {
    const cleanRef = reference.trim().toUpperCase();
    if (!/^SC-[A-Z0-9]{6,16}$/.test(cleanRef)) throw new NotFoundException('Réservation introuvable');
    const reservation = await this.repo.findOneBy({ reference: cleanRef, clientId });
    if (!reservation) throw new NotFoundException('Réservation introuvable');
    return toProfile(reservation);
  }

  async cancelForClient(id: number, clientId: number): Promise<ReservationProfile> {
    const result = await this.dataSource.transaction(async manager => {
      const reservation = await manager.findOne(ReservationEntity, { where: { id, clientId }, lock: { mode: 'pessimistic_write' } });
      if (!reservation) throw new NotFoundException(`Réservation ${id} introuvable`);
      if (!BLOCKING_STATUSES.includes(reservation.status) || reservation.startsAt.getTime() <= Date.now()) throw new ConflictException('Cette réservation ne peut plus être annulée');
      reservation.status = 'annulee';
      const saved = await manager.save(ReservationEntity, reservation);
      await manager.save(NotificationEntity, manager.create(NotificationEntity, {
        eventKey: `reservation.client.cancelled.${saved.id}`, kind: 'reservation_annulee',
        title: 'Réservation annulée par le client', message: `Réservation ${saved.reference}`,
        resourceId: saved.id, recipientUserId: null, readAt: null,
      }));
      await manager.save(NotificationEntity, manager.create(NotificationEntity, {
        eventKey: `client.reservation.annulee.${saved.id}`, kind: 'reservation_status',
        title: 'Réservation annulée', message: `Votre réservation ${saved.reference} est annulée.`,
        resourceId: saved.id, recipientUserId: clientId, readAt: null,
      }));
      if(saved.status==='annulee') await this.emailService.enqueue(manager,saved,'annulee');
      return toProfile(saved);
    });
    this.emailService.kick();
    return result;
  }

  private guestHash(code: string): string {
    // La clé est celle du backend : on ne conserve jamais le code en clair dans MySQL.
    const secret = process.env.JWT_SECRET;
    if (!secret) throw new Error('JWT_SECRET doit être configuré');
    return createHmac('sha256', secret).update(normalizeGuestCode(code)).digest('hex');
  }

  /** Recherche par code privé haché ; aucune référence ou adresse e-mail à retaper.
   * Le nom complet est vérifié avant toute divulgation de statut. */
  private async validGuestBooking(visitorName: string, code: string, manager = this.repo.manager) {
    const hash = this.guestHash(code);
    const name = visitorName.trim().replace(/\s+/g, ' ').toLocaleLowerCase('fr');
    if (name.length < 2 || !(/^[A-F0-9]{10}$/.test(normalizeGuestCode(code)) || /^[A-HJ-NP-Z2-9]{10}$/.test(normalizeGuestCode(code)))) {
      throw new NotFoundException('Nom ou code incorrect');
    }
    const reservation = await manager.findOne(ReservationEntity, { where: { guestClaimHash: hash } });
    if (!reservation || !reservation.guestClaimHash ||
        !timingSafeEqual(Buffer.from(reservation.guestClaimHash, 'hex'), Buffer.from(hash, 'hex')) ||
        reservation.visitorName.trim().replace(/\s+/g, ' ').toLocaleLowerCase('fr') !== name) {
      throw new NotFoundException('Nom ou code incorrect');
    }
    return reservation;
  }

  async verifyGuest(visitorName: string, code: string) {
    const r = await this.validGuestBooking(visitorName, code);
    if (r.clientId !== null) throw new NotFoundException('Nom ou code incorrect');
    return { reference: r.reference, startsAt: r.startsAt, partySize: r.partySize, tableId: r.tableId, status: r.status };
  }

  async claimForClient(clientId: number, visitorName: string, code: string): Promise<ReservationProfile> {
    return this.dataSource.transaction(async manager => {
      const r = await this.validGuestBooking(visitorName, code, manager);
      const reservation = await manager.findOne(ReservationEntity, { where: { id: r.id }, lock: { mode: 'pessimistic_write' } });
      if (!reservation || (reservation.clientId !== null && reservation.clientId !== clientId)) {
        throw new ConflictException('Cette réservation est déjà associée à un autre compte');
      }
      reservation.clientId = clientId;
      const saved = await manager.save(reservation);
      if (['confirmee', 'refusee', 'annulee', 'terminee'].includes(saved.status)) {
        await manager.getRepository(NotificationEntity).upsert({
          eventKey: `client.claim.${saved.id}.${saved.status}`,
          kind: 'reservation_status', title: 'Statut de votre réservation',
          message: `Réservation ${saved.reference} : ${saved.status}.`,
          resourceId: saved.id, recipientUserId: clientId, readAt: null,
        }, ['eventKey']);
      }
      return toProfile(saved);
    });
  }

  async findAvailability(startsAtInput: string, partySizeInput: string): Promise<TableEntity[]> {
    const startsAt = this.parseStart(startsAtInput);
    const partySize = this.parsePositiveInteger(partySizeInput, 'Nombre de personnes');
    this.validateSlot(startsAt, defaultDurationMinutes());
    const end = new Date(startsAt.getTime() + defaultDurationMinutes() * 60_000);
    const rows: Array<{ id: number }> = await this.dataSource.query(
      `SELECT t.id
       FROM cafe_tables t
       WHERE t.status <> 'indisponible' AND t.archived = 0
         AND t.capacity >= ?
         AND NOT EXISTS (
           SELECT 1 FROM reservations r
           WHERE r.table_id = t.id
             AND (r.status = 'confirmee' OR (r.status = 'en_attente' AND r.starts_at > ?))
             AND r.starts_at < ?
             AND DATE_ADD(r.starts_at, INTERVAL r.duration_minutes MINUTE) > ?
         )
       ORDER BY t.table_number ASC`,
      [partySize, new Date(), end, startsAt],
    );
    if (!rows.length) return [];
    return this.dataSource.getRepository(TableEntity).find({
      where: { id: In(rows.map((row) => row.id)) },
      order: { tableNumber: 'ASC' },
    });
  }

  async create(dto: CreateReservationDto, clientId: number | null = null): Promise<ReservationProfile & { guestCode?: string }> {
    const startsAt = this.parseStart(dto.startsAt);
    const durationMinutes = dto.durationMinutes ?? defaultDurationMinutes();
    this.validateSlot(startsAt, durationMinutes);
    const visitorName = dto.visitorName.trim().replace(/\s+/gu, ' ');
    if (visitorName.length < 2 || (clientId === null && !/^\S+ .+$/u.test(visitorName))) throw new BadRequestException('Nom et prénom requis');
    if (clientId === null && (!dto.phone || !validPhone(dto.phone))) throw new BadRequestException('Un numéro de téléphone valide est obligatoire pour les visiteurs');
    if (dto.phone && !validPhone(dto.phone)) throw new BadRequestException('Numéro de téléphone invalide');
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();
    try {
      if (clientId === null) await this.guestVerification.consume(queryRunner.manager, dto.email, dto.emailProof);
      const tableRows = await queryRunner.manager.query(
        'SELECT * FROM cafe_tables WHERE id = ? FOR UPDATE',
        [dto.tableId],
      );
      const table = tableRows[0] as TableEntity | undefined;
      if (!table) throw new NotFoundException(`Table ${dto.tableId} introuvable`);
      if (table.status === 'indisponible' || table.archived) {
        throw new ConflictException('Cette table est indisponible');
      }
      if (table.capacity < dto.partySize) {
        throw new ConflictException('La capacité de cette table est insuffisante');
      }
      const endsAt = new Date(startsAt.getTime() + durationMinutes * 60_000);
      const overlaps = await queryRunner.manager.query(
        `SELECT id FROM reservations
         WHERE table_id = ?
           AND (status = 'confirmee' OR (status = 'en_attente' AND starts_at > ?))
           AND starts_at < ?
           AND DATE_ADD(starts_at, INTERVAL duration_minutes MINUTE) > ?
         LIMIT 1 FOR UPDATE`,
        [dto.tableId, new Date(), endsAt, startsAt],
      );
      if (overlaps.length > 0) {
        throw new ConflictException('Cette table est déjà réservée sur ce créneau');
      }
      const reference = `SC-${randomBytes(5).toString('hex').toUpperCase()}`;
      const guestCode = clientId === null ? createGuestCode() : undefined;
      const entity = queryRunner.manager.create(ReservationEntity, {
        reference,
        guestClaimHash: guestCode ? this.guestHash(guestCode) : null,
        visitorName,
        email: normalizeEmail(dto.email),
        phone: dto.phone ? normalizePhone(dto.phone) : null,
        startsAt,
        durationMinutes,
        partySize: dto.partySize,
        tableId: dto.tableId,
        status: 'en_attente',
        clientId,
      });
      const saved = await queryRunner.manager.save(ReservationEntity, entity);
      // Persist notification in the SAME transaction: no reservation without its event.
      // The unique event key protects against duplicate notification rows.
      await queryRunner.manager.save(NotificationEntity, queryRunner.manager.create(NotificationEntity, {
        eventKey: `reservation.created.${saved.id}`,
        kind: 'reservation_created',
        title: 'Nouvelle réservation',
        message: `Réservation ${saved.reference} : ${saved.partySize} personne(s)`,
        resourceId: saved.id,
        recipientUserId: null,
        readAt: null,
      }));
      if(saved.clientId) await queryRunner.manager.save(NotificationEntity,queryRunner.manager.create(NotificationEntity,{eventKey:`client.reservation.created.${saved.id}`,kind:'reservation_status',title:'Réservation enregistrée',message:`Réservation ${saved.reference} en attente de confirmation.`,resourceId:saved.id,recipientUserId:saved.clientId,readAt:null}));
      await this.emailService.enqueue(queryRunner.manager,saved,'en_attente',guestCode);
      await queryRunner.commitTransaction();
      this.emailService.kick();
      return { ...toProfile(saved), ...(guestCode ? { guestCode } : {}) };
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  /** A manager can reschedule a reservation. Lock the target table to prevent
   *  simultaneous bookings from selecting the same slot. */
  async update(id: number, dto: UpdateReservationDto): Promise<ReservationProfile> {
    const runner = this.dataSource.createQueryRunner();
    await runner.connect();
    await runner.startTransaction();
    try {
      const reservation = await runner.manager.findOne(ReservationEntity, {
        where: { id }, lock: { mode: 'pessimistic_write' },
      });
      if (!reservation) throw new NotFoundException(`Réservation ${id} introuvable`);
      if (!BLOCKING_STATUSES.includes(reservation.status)) {
        throw new ConflictException('Cette réservation ne peut plus être modifiée');
      }
      const startsAt = dto.startsAt !== undefined ? this.parseStart(dto.startsAt) : reservation.startsAt;
      if (startsAt.getTime() <= Date.now()) throw new BadRequestException('Créneau passé');
      const tableId = dto.tableId ?? reservation.tableId;
      const partySize = dto.partySize ?? reservation.partySize;
      const duration = dto.durationMinutes ?? reservation.durationMinutes;
      this.validateSlot(startsAt, duration);
      // Lock both old and new table in deterministic order to avoid deadlocks.
      const tables: TableEntity[] = await runner.manager.query(
        'SELECT * FROM cafe_tables WHERE id IN (?, ?) ORDER BY id FOR UPDATE',
        [reservation.tableId, tableId],
      );
      const table = tables.find((row) => row.id === tableId);
      if (!table) throw new NotFoundException(`Table ${tableId} introuvable`);
      if (table.archived || table.status === 'indisponible' || table.capacity < partySize) {
        throw new ConflictException('Table indisponible ou capacité insuffisante');
      }
      const endsAt = new Date(startsAt.getTime() + duration * 60_000);
      const conflicts: Array<{ id: number }> = await runner.manager.query(
        `SELECT id FROM reservations
         WHERE id <> ? AND table_id = ?
           AND (status = 'confirmee' OR (status = 'en_attente' AND starts_at > ?))
           AND starts_at < ?
           AND DATE_ADD(starts_at, INTERVAL duration_minutes MINUTE) > ? LIMIT 1 FOR UPDATE`,
        [id, tableId, new Date(), endsAt, startsAt],
      );
      if (conflicts.length) throw new ConflictException('Cette table est réservée sur ce créneau');
      Object.assign(reservation, dto, { startsAt, tableId, partySize, durationMinutes: duration });
      const saved = await runner.manager.save(ReservationEntity, reservation);
      await runner.commitTransaction();
      return toProfile(saved);
    } catch (error) {
      await runner.rollbackTransaction();
      throw error;
    } finally { await runner.release(); }
  }

  async changeLifecycle(id: number, action: 'cancel' | 'complete'): Promise<ReservationProfile> {
    const result = await this.dataSource.transaction(async manager => {
      const reservation = await manager.findOne(ReservationEntity, { where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!reservation) throw new NotFoundException(`Réservation ${id} introuvable`);
      if (action === 'cancel' && !BLOCKING_STATUSES.includes(reservation.status))
        throw new ConflictException('La réservation ne peut plus être annulée');
      if (action === 'complete' && reservation.status !== 'confirmee')
        throw new ConflictException('Seule une réservation confirmée peut être terminée');
      reservation.status = action === 'cancel' ? 'annulee' : 'terminee';
      const saved = await manager.save(ReservationEntity, reservation);
      await manager.save(NotificationEntity, manager.create(NotificationEntity, {
        eventKey: `reservation.${saved.status}.${saved.id}`, kind: `reservation_${saved.status}`,
        title: action === 'cancel' ? 'Réservation annulée' : 'Réservation terminée',
        message: `Réservation ${saved.reference} : ${saved.status}.`,
        resourceId: saved.id, recipientUserId: null, readAt: null,
      }));
      if (saved.clientId) await manager.save(NotificationEntity, manager.create(NotificationEntity, {
        eventKey: `client.reservation.${saved.status}.${saved.id}`, kind: 'reservation_status',
        title: action === 'cancel' ? 'Réservation annulée' : 'Réservation terminée',
        message: `Réservation ${saved.reference} : ${saved.status}.`,
        resourceId: saved.id, recipientUserId: saved.clientId, readAt: null,
      }));
      if(saved.status==='annulee') await this.emailService.enqueue(manager,saved,'annulee');
      return toProfile(saved);
    });
    this.emailService.kick();
    return result;
  }

  async setStatus(id: number, status: Extract<ReservationStatus, 'confirmee' | 'refusee'>): Promise<ReservationProfile> {
    const saved = await this.dataSource.transaction(async (manager) => {
      // Row lock keeps confirm/refuse mutually exclusive under concurrent requests.
      const reservation = await manager.findOne(ReservationEntity, { where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!reservation) throw new NotFoundException(`Réservation ${id} introuvable`);
      if (reservation.status !== 'en_attente') throw new ConflictException('Cette réservation ne peut plus être traitée');
      if (status === 'confirmee' && reservation.startsAt.getTime() <= Date.now()) throw new ConflictException('Ce créneau est expiré');
      reservation.status = status;
      const updated = await manager.save(ReservationEntity, reservation);
      await manager.save(NotificationEntity, manager.create(NotificationEntity, {
        eventKey: `reservation.${status}.${updated.id}`,
        kind: `reservation_${status}`,
        title: status === 'confirmee' ? 'Réservation confirmée' : 'Réservation refusée',
        message: `Réservation ${updated.reference}`,
        resourceId: updated.id,
        recipientUserId: null,
        readAt: null,
      }));
      if (updated.clientId) {
        await manager.save(NotificationEntity, manager.create(NotificationEntity, {
          eventKey: `client.reservation.${status}.${updated.id}`,
          kind: 'reservation_status',
          title: status === 'confirmee' ? 'Réservation confirmée' : 'Réservation refusée',
          message: `Votre réservation ${updated.reference} est ${status === 'confirmee' ? 'confirmée' : 'refusée'}.`,
          resourceId: updated.id, recipientUserId: updated.clientId, readAt: null,
        }));
      }
      if(status==='confirmee')await manager.insert(NotificationEntity,{eventKey:`server.reservation.confirm.${updated.id}`,kind:'reservation_confirmed',title:'Réservation confirmée',message:`Réservation ${updated.reference} à accueillir.`,resourceId:updated.id,recipientRole:'serveur',recipientUserId:null,readAt:null});
      await this.emailService.enqueue(manager,updated,status);
      return updated;
    });
    this.emailService.kick();
    return toProfile(saved);
  }

  private parseStart(value: string): Date {
    if (typeof value !== 'string' || !/(?:Z|[+-]\d{2}:\d{2})$/i.test(value)) throw new BadRequestException('La date doit inclure son fuseau horaire');
    const date = new Date(value);
    if (!Number.isFinite(date.getTime()) || date.getTime() <= Date.now()) {
      throw new BadRequestException('La date de réservation doit être future et valide');
    }
    return date;
  }

  private validateSlot(startsAt:Date,duration:number) {
    const error=bookingError(startsAt,duration,new Date(),policyFromEnv(process.env));
    if (error) throw new BadRequestException(error);
  }

  async findByPublicReference(reference:string,code:string,cancel=false) {
    const result=await this.dataSource.transaction(async manager=>{
      const r=await manager.findOne(ReservationEntity,{where:{reference:reference.toUpperCase()},lock:{mode:'pessimistic_write'}});
      const hash=this.guestHash(code);
      if (!r || !r.guestClaimHash || !/^[a-f0-9]{64}$/.test(r.guestClaimHash) || !timingSafeEqual(Buffer.from(r.guestClaimHash,'hex'),Buffer.from(hash,'hex')) || r.clientId!==null) throw new NotFoundException('Référence ou code incorrect');
      if (cancel) {
        if (!BLOCKING_STATUSES.includes(r.status) || r.startsAt.getTime()<=Date.now()) throw new ConflictException('Cette réservation ne peut plus être annulée');
        r.status='annulee';
        await manager.save(ReservationEntity,r);
        await manager.save(NotificationEntity,manager.create(NotificationEntity,{eventKey:`reservation.guest.cancelled.${r.id}`,kind:'reservation_annulee',title:'Réservation annulée par le visiteur',message:`Réservation ${r.reference}`,resourceId:r.id,recipientUserId:null,readAt:null}));
        await this.emailService.enqueue(manager,r,'annulee');
      }
      return {reference:r.reference,startsAt:r.startsAt,partySize:r.partySize,tableId:r.tableId,status:r.status};
    });
    if(cancel)this.emailService.kick();
    return result;
  }

  private parsePositiveInteger(value: string, label: string): number {
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed < 1) throw new BadRequestException(`${label} invalide`);
    return parsed;
  }
}
