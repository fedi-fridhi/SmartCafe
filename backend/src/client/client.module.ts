import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module.js';
import { UserEntity } from '../users/user.entity.js';
import { OrdersModule } from '../orders/orders.module.js';
import { ReservationsModule } from '../reservations/reservations.module.js';
import { ClientController } from './client.controller.js';

@Module({
  imports: [TypeOrmModule.forFeature([UserEntity]), AuthModule, OrdersModule, ReservationsModule],
  controllers: [ClientController],
})
export class ClientModule {}
