import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { Request } from 'express';
import { EmailVerificationService } from './email-verification.service.js';
import { isRevoked } from './session-revocation.js';
import { UserEntity } from '../users/user.entity.js';

export interface JwtPayload {
  sub: number;
  email: string;
  role: string;
  sv?:number;
}

/**
 * Garde JWT — lit le token depuis le cookie HttpOnly `smartcafe_token`.
 *
 * Sécurité :
 * - Le token n'est jamais lu depuis localStorage ni un header Authorization.
 * - L'utilisateur est rechargé depuis la base à chaque requête :
 *   un compte désactivé est immédiatement rejeté, même avec un JWT valide.
 *
 * Architecture :
 * - Injecte Repository<UserEntity> directement via @InjectRepository
 *   (évite la dépendance circulaire AuthModule ↔ UsersModule).
 */
@Injectable()
export class JwtCookieGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    @InjectRepository(UserEntity)
    private readonly userRepo: Repository<UserEntity>,
    private readonly verification: EmailVerificationService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request>();
    const token: string | undefined = (req as any).cookies?.smartcafe_token;

    if (!token) {
      throw new UnauthorizedException('Non authentifié');
    }

    let payload: JwtPayload;
    try {
      payload = this.jwtService.verify<JwtPayload>(token);
      if(await isRevoked(this.userRepo.manager,token))throw new Error('Session révoquée');
    } catch {
      throw new UnauthorizedException('Session expirée ou invalide');
    }

    // Re-vérification en base : rejette les comptes désactivés même avec un token valide
    const user = await this.userRepo.findOneBy({ id: payload.sub });
    if (!user || !user.active || user.email !== payload.email || user.role !== payload.role || Number(user.sessionVersion??0)!==Number(payload.sv??0)) {
      throw new UnauthorizedException('Compte désactivé ou introuvable');
    }

    await this.verification.assertVerified(user);
    (req as any).user = user;
    return true;
  }
}
