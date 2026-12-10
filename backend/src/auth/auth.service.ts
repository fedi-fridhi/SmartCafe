import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { JwtService } from '@nestjs/jwt';
import { Repository } from 'typeorm';
import { randomUUID } from 'node:crypto';
import * as bcrypt from 'bcryptjs';
import { UserEntity } from '../users/user.entity.js';
import { revokeAuthSession } from './session-revocation.js';
import type { JwtPayload } from './jwt-cookie.guard.js';
import { normalizeEmail, isDuplicateKey } from '../shared/security-utils.js';
import type { RegisterDto } from './dto/register.dto.js';

/**
 * AuthService ne dépend pas de UsersService pour éviter la dépendance circulaire.
 * Il injecte directement Repository<UserEntity> via @nestjs/typeorm.
 *
 * UsersService reste responsable de la gestion des comptes (CRUD serveurs).
 * AuthService se concentre sur la validation des credentials et la création de tokens.
 */
@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(UserEntity)
    private readonly userRepo: Repository<UserEntity>,
    private readonly jwtService: JwtService,
  ) {}

  /**
   * Valide email + mot de passe.
   * Résistant au timing attack : compare toujours un hash (même si l'utilisateur
   * est introuvable) pour garantir un temps de réponse constant.
   */
  async validateCredentials(
    email: string,
    password: string,
  ): Promise<UserEntity> {
    const user = await this.userRepo.findOneBy({ email: normalizeEmail(email) });

    // Hash factice utilisé quand l'utilisateur n'existe pas (prévient le timing attack)
    const dummyHash =
      '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxdL1A0.FyktTMt1kx9YED9yAKK';
    const hashToCompare = user?.passwordHash ?? dummyHash;
    const valid = await bcrypt.compare(password, hashToCompare);

    if (!user || !valid || !user.active) {
      throw new UnauthorizedException('Identifiants incorrects ou compte désactivé');
    }
    return user;
  }

  async registerClient(dto: RegisterDto): Promise<UserEntity> {
    const email = normalizeEmail(dto.email);
    const existing = await this.userRepo.findOneBy({ email: normalizeEmail(email) });
    if (existing) throw new ConflictException('Impossible de créer ce compte avec ces informations');

    const user = this.userRepo.create({
      name: dto.name.trim(),
      email,
      passwordHash: await bcrypt.hash(dto.password, 12),
      role: 'client',
      active: true,
    });
    try { return await this.userRepo.save(user); }
    catch (error) {
      if (isDuplicateKey(error)) throw new ConflictException('Impossible de créer ce compte avec ces informations');
      throw error;
    }
  }

  async revoke(token:unknown){await revokeAuthSession(this.userRepo.manager,this.jwtService,token);}

  /** Génère le JWT signé avec le secret chargé depuis .env via ConfigModule. */
  createToken(user: UserEntity): string {
    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      sv: Number(user.sessionVersion??0),
    };
    return this.jwtService.sign(payload,{jwtid:randomUUID()});
  }
}
