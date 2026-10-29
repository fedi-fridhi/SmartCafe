import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { randomBytes } from 'node:crypto';
import { DataSource, IsNull, Repository } from 'typeorm';
import { TableEntity } from '../tables/table.entity.js';
import { CreateReservationDto } from './dto/create-reservation.dto.js';
import { ReservationEntity, type ReservationStatus } from './reservation.entity.js';
import type { ReservationProfile } from './reservation.types.js';
import { EmailService } from '../email/email.service.js';

const BLOCKING_STATUSES = ['en_attente', 'confirmee'];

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
    phone: entity.phone,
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
export class ReservationsService {
  constructor(
    @InjectRepository(ReservationEntity)
    private readonly repo: Repository<ReservationEntity>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly emailService: EmailService,
  ) {}

  async findAll(): Promise<ReservationProfile[]> {
    const rows = await this.repo.find({ order: { startsAt: 'ASC', createdAt: 'ASC' } });
    return rows.map(toProfile);
  }

  async findForClient(clientId: number): Promise<ReservationProfile[]> {
    const rows = await this.repo.find({ where: { clientId }, order: { startsAt: 'ASC', createdAt: 'ASC' } });
    return rows.map(toProfile);
  }

  async cancelForClient(id: number, clientId: number): Promise<ReservationProfile> {
    const reservation = await this.repo.findOneBy({ id, clientId });
    if (!reservation) throw new NotFoundException(`Réservation ${id} introuvable`);
    if (!['en_attente', 'confirmee'].includes(reservation.status)) {
      throw new ConflictException('Cette réservation ne peut plus être annulée');
    }
    reservation.status = 'annulee';
    return toProfile(await this.repo.save(reservation));
  }

  async claimForClient(clientId: number, reference: string, email: string, phone: string): Promise<ReservationProfile> {
    const reservation = await this.repo.findOneBy({ reference, email, phone, clientId: IsNull() });
    if (!reservation) throw new NotFoundException('Réservation non trouvée ou déjà rattachée');
    reservation.clientId = clientId;
    return toProfile(await this.repo.save(reservation));
  }

  async findAvailability(startsAtInput: string, partySizeInput: string): Promise<TableEntity[]> {
    const startsAt = this.parseStart(startsAtInput);
    const partySize = this.parsePositiveInteger(partySizeInput, 'Nombre de personnes');
    const end = new Date(startsAt.getTime() + defaultDurationMinutes() * 60_000);
    return this.dataSource.query(
      `SELECT t.*
       FROM cafe_tables t
       WHERE t.status <> 'indisponible'
         AND t.capacity >= ?
         AND NOT EXISTS (
           SELECT 1 FROM reservations r
           WHERE r.table_id = t.id
             AND r.status IN ('en_attente', 'confirmee')
             AND r.starts_at < ?
             AND DATE_ADD(r.starts_at, INTERVAL r.duration_minutes MINUTE) > ?
         )
       ORDER BY t.table_number ASC`,
      [partySize, end, startsAt],
    );
  }

  async create(dto: CreateReservationDto, clientId: number | null = null): Promise<ReservationProfile> {
    const startsAt = this.parseStart(dto.startsAt);
    const durationMinutes = dto.durationMinutes ?? defaultDurationMinutes();
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();
    try {
      const tableRows = await queryRunner.manager.query(
        'SELECT * FROM cafe_tables WHERE id = ? FOR UPDATE',
        [dto.tableId],
      );
      const table = tableRows[0] as TableEntity | undefined;
      if (!table) throw new NotFoundException(`Table ${dto.tableId} introuvable`);
      if (table.status === 'indisponible') {
        throw new ConflictException('Cette table est indisponible');
      }
      if (table.capacity < dto.partySize) {
        throw new ConflictException('La capacité de cette table est insuffisante');
      }
      const endsAt = new Date(startsAt.getTime() + durationMinutes * 60_000);
      const overlaps = await queryRunner.manager.query(
        `SELECT id FROM reservations
         WHERE table_id = ?
           AND status IN (?, ?)
           AND starts_at < ?
           AND DATE_ADD(starts_at, INTERVAL duration_minutes MINUTE) > ?
         LIMIT 1`,
        [dto.tableId, BLOCKING_STATUSES[0], BLOCKING_STATUSES[1], endsAt, startsAt],
      );
      if (overlaps.length > 0) {
        throw new ConflictException('Cette table est déjà réservée sur ce créneau');
      }
      const reference = `SC-${Date.now().toString(36).toUpperCase()}-${randomBytes(3).toString('hex').toUpperCase()}`;
      const entity = queryRunner.manager.create(ReservationEntity, {
        reference,
        visitorName: dto.visitorName,
        email: dto.email,
        phone: dto.phone,
        startsAt,
        durationMinutes,
        partySize: dto.partySize,
        tableId: dto.tableId,
        status: 'en_attente',
        clientId,
      });
      const saved = await queryRunner.manager.save(ReservationEntity, entity);
      await queryRunner.commitTransaction();
      return toProfile(saved);
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  async setStatus(id: number, status: Extract<ReservationStatus, 'confirmee' | 'refusee'>): Promise<ReservationProfile> {
    const reservation = await this.repo.findOneBy({ id });
    if (!reservation) throw new NotFoundException(`Réservation ${id} introuvable`);
    if (reservation.status !== 'en_attente') {
      throw new ConflictException('Cette réservation ne peut plus être traitée');
    }
    reservation.status = status;
    const saved = await this.repo.save(reservation);
    if (status === 'confirmee') {
      await this.emailService.sendReservationConfirmation(saved);
    }
    return toProfile(saved);
  }

  private parseStart(value: string): Date {
    const date = new Date(value);
    if (!Number.isFinite(date.getTime()) || date.getTime() <= Date.now()) {
      throw new BadRequestException('La date de réservation doit être future et valide');
    }
    return date;
  }

  private parsePositiveInteger(value: string, label: string): number {
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed < 1) throw new BadRequestException(`${label} invalide`);
    return parsed;
  }
}
