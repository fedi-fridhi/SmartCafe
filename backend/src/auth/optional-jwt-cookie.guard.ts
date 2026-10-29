import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import type { Request } from 'express';
import { Repository } from 'typeorm';
import { UserEntity } from '../users/user.entity.js';
import type { JwtPayload } from './jwt-cookie.guard.js';

@Injectable()
export class OptionalJwtCookieGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    @InjectRepository(UserEntity)
    private readonly userRepo: Repository<UserEntity>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request>();
    const token: string | undefined = (req as any).cookies?.smartcafe_token;
    if (!token) return true;

    try {
      const payload = this.jwtService.verify<JwtPayload>(token);
      const user = await this.userRepo.findOneBy({ id: payload.sub });
      if (user?.active) (req as any).user = user;
    } catch {
      // An invalid optional cookie does not prevent public reservation access.
    }
    return true;
  }
}
