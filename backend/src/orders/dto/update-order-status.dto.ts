import { IsEnum } from 'class-validator';
import type { OrderStatus } from '../order.entity.js';

export class UpdateOrderStatusDto {
  @IsEnum(['en_attente', 'en_preparation', 'servie', 'payee', 'annulee'])
  status: OrderStatus;
}
