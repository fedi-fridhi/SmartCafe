import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module.js';
import { LoyaltyAccountEntity } from './loyalty-account.entity.js';
import { LoyaltyController } from './loyalty.controller.js';
import { LoyaltyRewardEntity } from './loyalty-reward.entity.js';
import { LoyaltyService } from './loyalty.service.js';
import { LoyaltySettingEntity } from './loyalty-setting.entity.js';
import { LoyaltyTransactionEntity } from './loyalty-transaction.entity.js';
import { OrderEntity } from '../orders/order.entity.js';
import { UserEntity } from '../users/user.entity.js';

@Module({
  imports: [TypeOrmModule.forFeature([LoyaltyAccountEntity, LoyaltyTransactionEntity, LoyaltyRewardEntity, LoyaltySettingEntity, OrderEntity, UserEntity]), AuthModule],
  controllers: [LoyaltyController],
  providers: [LoyaltyService],
  exports: [LoyaltyService],
})
export class LoyaltyModule {}
