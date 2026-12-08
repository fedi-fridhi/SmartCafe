import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UserEntity } from './user.entity.js';
import { AdminController } from './admin.controller.js';
import { UsersController } from './users.controller.js';
import { UsersService } from './users.service.js';
import { AuthModule } from '../auth/auth.module.js';

/**
 * UsersModule importe AuthModule pour avoir accès à JwtCookieGuard et RolesGuard
 * (exportés par AuthModule) utilisés dans UsersController.
 *
 * Sens unique : UsersModule → AuthModule
 * AuthModule n'importe plus UsersModule → pas de dépendance circulaire.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([UserEntity]),
    AuthModule,
  ],
  controllers: [UsersController, AdminController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
