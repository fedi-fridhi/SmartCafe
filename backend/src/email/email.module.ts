import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TableEntity } from '../tables/table.entity.js';
import { ReservationEntity } from '../reservations/reservation.entity.js';
import { EmailOutboxEntity } from './email-outbox.entity.js';
import { EmailService } from './email.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([EmailOutboxEntity, TableEntity, ReservationEntity])],
  providers: [EmailService],
  exports: [EmailService],
})
export class EmailModule {}
