import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EmailModule } from '../email/email.module.js';
import { EmailVerificationService } from './email-verification.service.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { JwtCookieGuard } from './jwt-cookie.guard.js';
import { RolesGuard } from './roles.guard.js';
import { UserEntity } from '../users/user.entity.js';
import { OptionalJwtCookieGuard } from './optional-jwt-cookie.guard.js';

/**
 * AuthModule n'importe plus UsersModule.
 *
 * AuthService et JwtCookieGuard injectent directement Repository<UserEntity>
 * via TypeOrmModule.forFeature([UserEntity]).
 *
 * Cela supprime la dépendance circulaire :
 *   AuthModule → UsersModule → JwtCookieGuard (besoin de JwtService) → AuthModule
 *
 * UsersModule importe AuthModule (sens unique) pour avoir accès aux guards.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([UserEntity]),
    EmailModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (cfg: ConfigService) => ({
        secret: cfg.getOrThrow<string>('JWT_SECRET'),
        signOptions: { expiresIn: '8h' },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, EmailVerificationService, JwtCookieGuard, RolesGuard, OptionalJwtCookieGuard],
  exports: [AuthService, EmailVerificationService, JwtCookieGuard, RolesGuard, OptionalJwtCookieGuard, JwtModule],
})
export class AuthModule {}
