import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module.js';
import { UserEntity } from '../users/user.entity.js';
import { NotificationEntity } from './notification.entity.js';
import { NotificationsController, BaristaNotificationsController, ClientNotificationsController, ServerNotificationsController } from './notifications.controller.js';
import { NotificationsService } from './notifications.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([NotificationEntity, UserEntity]), AuthModule],
  providers: [NotificationsService],
  controllers: [NotificationsController, BaristaNotificationsController, ClientNotificationsController, ServerNotificationsController],
  exports: [TypeOrmModule],
})
export class NotificationsModule {}
