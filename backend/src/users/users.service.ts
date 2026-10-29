import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcryptjs';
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
    return this.repo.findOneBy({ email });
  }

  /** Utilisé par JwtCookieGuard — vérifie active à chaque requête. */
  async findById(id: number): Promise<UserEntity | null> {
    return this.repo.findOneBy({ id });
  }

  /** Liste uniquement les serveurs (pas les gérants). */
  async findAllServeurs(): Promise<UserProfile[]> {
    const users = await this.repo.find({
      where: { role: 'serveur' },
      order: { createdAt: 'ASC' },
    });
    return users.map(toProfile);
  }

  /** Crée un compte serveur. Refuse l'unicité d'e-mail. */
  async createServeur(dto: CreateUserDto): Promise<UserProfile> {
    const existing = await this.repo.findOneBy({ email: dto.email });
    if (existing) {
      throw new ConflictException('Cet e-mail est déjà utilisé');
    }
    const passwordHash = await bcrypt.hash(dto.password, 12);
    const user = this.repo.create({
      email: dto.email,
      name: dto.name,
      passwordHash,
      role: 'serveur',
      active: true,
    });
    const saved = await this.repo.save(user);
    return toProfile(saved);
  }

  /** Désactive un compte serveur (pas les gérants). */
  async deactivate(id: number): Promise<{ ok: true }> {
    const user = await this.repo.findOneBy({ id });
    if (!user) throw new NotFoundException(`Utilisateur ${id} introuvable`);
    if (user.role === 'gerant') {
      throw new ForbiddenException('Impossible de désactiver un gérant');
    }

    await this.repo.update(id, { active: false });
    return { ok: true };
  }

  async updateServeur(id: number, dto: UpdateUserDto): Promise<UserProfile> {
    const user = await this.repo.findOneBy({ id });
    if (!user) throw new NotFoundException(`Utilisateur ${id} introuvable`);
    if (user.role === 'gerant') throw new ForbiddenException('Impossible de modifier un gérant');
    if (dto.email && dto.email !== user.email) {
      const duplicate = await this.repo.findOneBy({ email: dto.email });
      if (duplicate) throw new ConflictException('Cet e-mail est déjà utilisé');
    }
    if (dto.name !== undefined) user.name = dto.name;
    if (dto.email !== undefined) user.email = dto.email;
    if (dto.password !== undefined) user.passwordHash = await bcrypt.hash(dto.password, 12);
    return toProfile(await this.repo.save(user));
  }

  /** Réactive un compte serveur. */
  async reactivate(id: number): Promise<{ ok: true }> {
    const user = await this.repo.findOneBy({ id });
    if (!user) throw new NotFoundException(`Utilisateur ${id} introuvable`);
    if (user.role === 'gerant') {
      throw new ForbiddenException('Impossible de modifier un gérant');
    }
    await this.repo.update(id, { active: true });
    return { ok: true };
  }
}
