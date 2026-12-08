import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module.js';
import { ProductEntity } from '../products/product.entity.js';
import { TableEntity } from '../tables/table.entity.js';
import { UserEntity } from '../users/user.entity.js';
import { OrderItemEntity } from './order-item.entity.js';
import { OrderEntity } from './order.entity.js';
import { PaymentRecordEntity } from './payment-record.entity.js';
import { TpePaymentEntity } from './tpe-payment.entity.js';
import { TpePaymentsController } from './tpe-payments.controller.js';
import { OrdersController } from './orders.controller.js';
import { ProductsModule } from '../products/products.module.js';
import { OrdersService } from './orders.service.js';
import { LoyaltyModule } from '../loyalty/loyalty.module.js';

@Module({
  imports: [TypeOrmModule.forFeature([OrderEntity, OrderItemEntity, PaymentRecordEntity, TpePaymentEntity, ProductEntity, TableEntity, UserEntity]), AuthModule, LoyaltyModule, ProductsModule],
  controllers: [OrdersController, TpePaymentsController],
  providers: [OrdersService],
  exports: [OrdersService],
})
export class OrdersModule {}
