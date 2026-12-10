import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { NotificationEntity } from '../notifications/notification.entity.js';
import { TableEntity } from './table.entity.js';
import type { CreateTableDto } from './dto/create-table.dto.js';
import type { UpdateTableDto } from './dto/update-table.dto.js';
import type { CafeTableStatus, TableCleanliness } from './table.entity.js';

@Injectable()
export class TablesService {
  constructor(
    @InjectRepository(TableEntity)
    private readonly repo: Repository<TableEntity>,
  ) {}

  findAll(): Promise<TableEntity[]> {
    return this.repo.find({ where: { archived: false }, order: { tableNumber: 'ASC' } });
  }

  async create(dto: CreateTableDto): Promise<TableEntity> {
    const existing = await this.repo.findOneBy({ tableNumber: dto.tableNumber });
    if (existing) throw new ConflictException('Ce numéro de table est déjà utilisé (y compris par une table archivée)');
    return this.repo.save(this.repo.create(dto));
  }

  async update(id: number, dto: UpdateTableDto): Promise<TableEntity> {
    const table = await this.repo.findOneBy({ id });
    if (!table || table.archived) throw new NotFoundException(`Table ${id} introuvable`);
    if (dto.tableNumber !== undefined && dto.tableNumber !== table.tableNumber) {
      const duplicate = await this.repo.findOneBy({ tableNumber: dto.tableNumber });
      if (duplicate) throw new ConflictException('Ce numéro de table est déjà utilisé');
    }
    // La disponibilité est gérée par les routes métier dédiées.
    const { status: _ignored, ...changes } = dto;
    Object.assign(table, changes);
    return this.repo.save(table);
  }

  async remove(id: number): Promise<{ ok: true }> {
    const table = await this.repo.findOneBy({ id });
    if (!table || table.archived) throw new NotFoundException(`Table ${id} introuvable`);
    // Active bookings and running orders must be handled before removing a table.
    const active = await this.repo.query(`
      SELECT id FROM reservations WHERE table_id = ?
      AND status IN ('en_attente', 'confirmee') AND starts_at >= NOW() LIMIT 1`, [id]);
    const running = await this.repo.query(`
      SELECT id FROM orders WHERE table_id = ?
      AND status IN ('en_attente', 'acceptee', 'en_preparation', 'prete') LIMIT 1`, [id]);
    if (active.length || running.length || table.status === 'occupee') {
      throw new ConflictException('Table occupée, réservée ou avec commandes en cours : terminez ces opérations avant suppression.');
    }
    // Archiving preserves foreign keys to past reservations/orders.
    await this.repo.update({ id }, { archived: true, status: 'indisponible' });
    return { ok: true };
  }

  async deactivate(id: number): Promise<{ ok: true }> {
    const table = await this.repo.findOneBy({ id });
    if (!table) throw new NotFoundException(`Table ${id} introuvable`);
    const futureConfirmed = await this.repo.query(
      `SELECT id FROM reservations
       WHERE table_id = ? AND status IN ('en_attente', 'confirmee')
       AND starts_at >= NOW()
       LIMIT 1`,
      [id],
    );
    if (futureConfirmed.length > 0) {
      throw new ConflictException('Cette table possède une réservation future active');
    }
    await this.repo.update(id, { status: 'indisponible' });
    return { ok: true };
  }

  async reactivate(id: number): Promise<TableEntity> {
    const table = await this.repo.findOneBy({ id });
    if (!table) throw new NotFoundException(`Table ${id} introuvable`);
    table.status = 'libre';
    return this.repo.save(table);
  }

  async checkoutTable(id: number): Promise<TableEntity> {
    // Same table lock as OrdersService.create: no new order can race with departure.
    return this.repo.manager.transaction(async manager => {
      const table = await manager.findOne(TableEntity,{where:{id},lock:{mode:'pessimistic_write'}});
      if (!table || table.archived) throw new NotFoundException(`Table ${id} introuvable`);
      if (table.status !== 'occupee') throw new ConflictException('Une table doit être occupée avant le départ');
      const pending = await manager.query(`SELECT id FROM orders WHERE table_id=? AND status<>'annulee'
        AND (status IN ('en_attente','acceptee','en_preparation','prete') OR (status='servie' AND payment_status NOT IN ('paye','rembourse'))) LIMIT 1 FOR UPDATE`,[id]);
      if (pending.length) throw new ConflictException('Une commande est encore en cours ou non réglée pour cette table');
      await manager.query(`INSERT INTO table_occupancy_sessions (table_id, started_at, ended_at, duration_minutes)
        SELECT ?, COALESCE(occupied_since, UTC_TIMESTAMP(3)), UTC_TIMESTAMP(3),
        GREATEST(1, TIMESTAMPDIFF(MINUTE, COALESCE(occupied_since, UTC_TIMESTAMP(3)), UTC_TIMESTAMP(3)))
        FROM cafe_tables WHERE id=?`, [id, id]);
      await manager.insert(NotificationEntity,{eventKey:`server.departure.${id}.${table.occupiedSince?.getTime()??Date.now()}`,kind:'table_departure',title:'Table à nettoyer',message:`Table ${table.tableNumber} : départ confirmé.`,resourceId:id,recipientRole:'serveur',recipientUserId:null,readAt:null});
      await manager.query("UPDATE notifications SET read_at=COALESCE(read_at,UTC_TIMESTAMP()) WHERE event_key LIKE ? AND read_at IS NULL",[`consumption.${id}.%`]);
      await manager.query('DELETE FROM table_order_access WHERE table_id=?',[id]);
      await manager.query('DELETE FROM table_email_access WHERE table_id=?',[id]);
      await manager.query("UPDATE table_access_requests SET status='expired' WHERE table_id=? AND status IN ('pending','approved')",[id]);
      table.status = 'libre';
      table.cleanliness = 'a_nettoyer';
      table.occupiedSince = null;
      return manager.save(TableEntity,table);
    });
  }

  async updateCleanliness(id: number, cleanliness: TableCleanliness): Promise<TableEntity> {
    const table = await this.repo.findOneBy({ id });
    if (!table) throw new NotFoundException(`Table ${id} introuvable`);
    if (table.status === 'indisponible') throw new ConflictException('Table hors service');
    const allowed: Record<TableCleanliness, TableCleanliness[]> = {
      propre: ['a_nettoyer'],
      a_nettoyer: ['nettoyage_en_cours'],
      nettoyage_en_cours: ['propre'],
    };
    if (!allowed[table.cleanliness].includes(cleanliness)) throw new ConflictException('Transition de nettoyage invalide');
    if (cleanliness === 'propre' && table.status === 'occupee') throw new ConflictException('La table est encore occupée');
    table.cleanliness = cleanliness;
    return this.repo.save(table);
  }

  async updateOperationalStatus(id: number, status: CafeTableStatus | undefined): Promise<TableEntity> {
    if (!status || !['libre', 'occupee'].includes(status)) {
      throw new ConflictException('État opérationnel invalide');
    }
    return this.repo.manager.transaction(async manager => {
      const table = await manager.findOne(TableEntity,{where:{id},lock:{mode:'pessimistic_write'}});
      if (!table || table.archived) throw new NotFoundException(`Table ${id} introuvable`);
      if (table.status === 'indisponible') throw new ConflictException('Cette table est désactivée');
      if (status === 'occupee' && table.cleanliness !== 'propre') throw new ConflictException('Nettoyez la table avant d’accueillir un client');
      if (table.status === 'occupee' && status === 'libre') throw new ConflictException('Utilisez la procédure de départ pour marquer la table à nettoyer');
      table.status = status;
      if (status === 'occupee' && !table.occupiedSince) { const [clock]=await manager.query('SELECT UTC_TIMESTAMP(3) AS nowUtc'); table.occupiedSince=clock.nowUtc; }
      return manager.save(TableEntity,table);
    });
  }
}
