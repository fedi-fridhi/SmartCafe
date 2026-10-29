import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TableEntity } from './table.entity.js';
import type { CreateTableDto } from './dto/create-table.dto.js';
import type { UpdateTableDto } from './dto/update-table.dto.js';
import type { CafeTableStatus } from './table.entity.js';

@Injectable()
export class TablesService {
  constructor(
    @InjectRepository(TableEntity)
    private readonly repo: Repository<TableEntity>,
  ) {}

  findAll(): Promise<TableEntity[]> {
    return this.repo.find({ order: { tableNumber: 'ASC' } });
  }

  async create(dto: CreateTableDto): Promise<TableEntity> {
    const existing = await this.repo.findOneBy({ tableNumber: dto.tableNumber });
    if (existing) throw new ConflictException('Ce numéro de table est déjà utilisé');
    return this.repo.save(this.repo.create(dto));
  }

  async update(id: number, dto: UpdateTableDto): Promise<TableEntity> {
    const table = await this.repo.findOneBy({ id });
    if (!table) throw new NotFoundException(`Table ${id} introuvable`);
    if (dto.tableNumber !== undefined && dto.tableNumber !== table.tableNumber) {
      const duplicate = await this.repo.findOneBy({ tableNumber: dto.tableNumber });
      if (duplicate) throw new ConflictException('Ce numéro de table est déjà utilisé');
    }
    Object.assign(table, dto);
    return this.repo.save(table);
  }

  async deactivate(id: number): Promise<{ ok: true }> {
    const table = await this.repo.findOneBy({ id });
    if (!table) throw new NotFoundException(`Table ${id} introuvable`);
    const futureConfirmed = await this.repo.query(
      `SELECT id FROM reservations
       WHERE table_id = ? AND status = 'confirmee'
       AND starts_at >= NOW()
       LIMIT 1`,
      [id],
    );
    if (futureConfirmed.length > 0) {
      throw new ConflictException('Cette table possède une réservation future confirmée');
    }
    await this.repo.update(id, { status: 'indisponible' });
    return { ok: true };
  }

  async updateOperationalStatus(id: number, status: CafeTableStatus | undefined): Promise<TableEntity> {
    if (!status || !['libre', 'occupee', 'en_nettoyage'].includes(status)) {
      throw new ConflictException('État opérationnel invalide');
    }
    const table = await this.repo.findOneBy({ id });
    if (!table) throw new NotFoundException(`Table ${id} introuvable`);
    if (table.status === 'indisponible') throw new ConflictException('Cette table est désactivée');
    table.status = status;
    return this.repo.save(table);
  }
}
