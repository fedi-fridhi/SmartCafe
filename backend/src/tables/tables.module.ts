import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module.js';
import { UserEntity } from '../users/user.entity.js';
import { TableEntity } from './table.entity.js';
import { TablesController } from './tables.controller.js';
import { ConsumptionService } from './consumption.service.js';
import { TablesService } from './tables.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([TableEntity, UserEntity]), AuthModule],
  controllers: [TablesController],
  providers: [TablesService, ConsumptionService],
  exports: [TablesService],
})
export class TablesModule {}
