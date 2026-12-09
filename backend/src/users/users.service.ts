import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import { normalizeEmail, isDuplicateKey } from '../shared/security-utils.js';
import { UserEntity } from './user.entity.js';
import type { CreateUserDto } from './dto/create-user.dto.js';
import type { UpdateUserDto } from './dto/update-user.dto.js';

/** Profil public — ne contient jamais passwordHash. */
export interface UserProfile {
  id: number;
  email: string;
  name: string;
  role: UserEntity['role'];
  active: boolean;
  createdAt: Date;
}

function toProfile(u: UserEntity): UserProfile {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    role: u.role,
    active: u.active,
    createdAt: u.createdAt,
  };
}

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(UserEntity)
    private readonly repo: Repository<UserEntity>,
  ) {}

  /** Utilisé par AuthService uniquement — retourne le hash. */
  async findByEmail(email: string): Promise<UserEntity | null> {
    return this.repo.findOneBy({ email: normalizeEmail(email) });
  }

  /** Utilisé par JwtCookieGuard — vérifie active à chaque requête. */
  async findById(id: number): Promise<UserEntity | null> {
    return this.repo.findOneBy({ id });
  }

  /** Liste les serveurs et baristas (pas les gérants). */
  async findAllServeurs(): Promise<UserProfile[]> {
    const users = await this.repo.find({
      where: { role: In(['serveur','barista']) },
      order: { createdAt: 'ASC' },
    });
    return users.map(toProfile);
  }

  /** Crée un compte serveur. Refuse l'unicité d'e-mail. */
  async createServeur(dto: CreateUserDto, role: UserEntity['role']='serveur'): Promise<UserProfile> {
    const email = normalizeEmail(dto.email);
    const existing = await this.repo.findOneBy({ email });
    if (existing) {
      throw new ConflictException('Cet e-mail est déjà utilisé');
    }
    const passwordHash = await bcrypt.hash(dto.password, 12);
    const user = this.repo.create({
      email,
      name: dto.name,
      passwordHash,
      role,
      active: true,
    });
    return toProfile(await this.saveUnique(user));
  }

  async removeServeur(id: number): Promise<{ ok: true }> {
    const user = await this.repo.findOneBy({ id });
    if (!user) throw new NotFoundException(`Compte ${id} introuvable`);
    if (!['serveur','barista'].includes(user.role)) throw new ForbiddenException('Seuls les comptes du personnel opérationnel peuvent être supprimés');
    const related = await this.repo.query('SELECT id FROM orders WHERE server_id = ? LIMIT 1', [id]);
    if (related.length) throw new ConflictException('Ce serveur est lié à des commandes : suppression interdite pour préserver leur historique.');
    await this.repo.delete({ id });
    return { ok: true };
  }

  /** Désactive un compte serveur (pas les gérants). */
  async deactivate(id: number): Promise<{ ok: true }> {
    const user = await this.repo.findOneBy({ id });
    if (!user) throw new NotFoundException(`Utilisateur ${id} introuvable`);
    if (!['serveur','barista'].includes(user.role)) {
      throw new ForbiddenException('Action réservée aux comptes serveur et barista');
    }

    await this.repo.update(id, { active: false });
    return { ok: true };
  }

  async updateServeur(id: number, dto: UpdateUserDto): Promise<UserProfile> {
    const user = await this.repo.findOneBy({ id });
    if (!user) throw new NotFoundException(`Utilisateur ${id} introuvable`);
    if (!['serveur','barista'].includes(user.role)) throw new ForbiddenException('Action réservée aux comptes serveur et barista');
    const email = dto.email === undefined ? undefined : normalizeEmail(dto.email);
    if (email && email !== user.email) {
      const duplicate = await this.repo.findOneBy({ email });
      if (duplicate) throw new ConflictException('Cet e-mail est déjà utilisé');
    }
    if (dto.name !== undefined) user.name = dto.name;
    const emailChanged = email !== undefined && email !== user.email;
    if (email !== undefined) user.email = email;
    if (dto.password !== undefined) user.passwordHash = await bcrypt.hash(dto.password, 12);
    if (!emailChanged) return toProfile(await this.saveUnique(user));
    try {
      return await this.repo.manager.transaction(async manager => {
        // The verification table is additive; older installations may not yet have it.
        await manager.query('SELECT id FROM users WHERE id=? FOR UPDATE',[id]);
        const tables = await manager.query("SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='user_email_verifications'");
        if (tables.length) await manager.query('DELETE FROM user_email_verifications WHERE user_id=?',[id]);
        return toProfile(await manager.save(UserEntity,user));
      });
    } catch (error) {
      if (isDuplicateKey(error)) throw new ConflictException('Cet e-mail est déjà utilisé');
      throw error;
    }
  }

  private async saveUnique(user: UserEntity): Promise<UserEntity> {
    try { return await this.repo.save(user); }
    catch (error) {
      if (isDuplicateKey(error)) throw new ConflictException('Cet e-mail est déjà utilisé');
      throw error;
    }
  }

  /** Réactive un compte serveur. */
  async reactivate(id: number): Promise<{ ok: true }> {
    const user = await this.repo.findOneBy({ id });
    if (!user) throw new NotFoundException(`Utilisateur ${id} introuvable`);
    if (!['serveur','barista'].includes(user.role)) {
      throw new ForbiddenException('Action réservée aux comptes serveur et barista');
    }
    await this.repo.update(id, { active: true });
    return { ok: true };
  }
}
