import { IsEnum } from 'class-validator';
import type { OrderStatus } from '../order.entity.js';

export class UpdateOrderStatusDto {
  @IsEnum(['en_attente', 'acceptee', 'en_preparation', 'prete', 'servie', 'payee', 'annulee'])
  status: OrderStatus;
}
