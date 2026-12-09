import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module.js';
import { EmailModule } from '../email/email.module.js';
import { UserEntity } from '../users/user.entity.js';
import { TableEntity } from '../tables/table.entity.js';
import { ReservationEntity } from './reservation.entity.js';
import { ReservationsController } from './reservations.controller.js';
import { GuestVerificationService } from './guest-verification.service.js';
import { ReservationsService } from './reservations.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([ReservationEntity, TableEntity, UserEntity]), AuthModule, EmailModule],
  controllers: [ReservationsController],
  providers: [ReservationsService, GuestVerificationService],
  exports: [ReservationsService, GuestVerificationService],
})
export class ReservationsModule {}
