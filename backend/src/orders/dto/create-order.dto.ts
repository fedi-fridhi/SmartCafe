import { IsInt, IsArray, IsString, ValidateNested, Min } from 'class-validator';
import { Type } from 'class-transformer';

class OrderLineDto {
  @IsString() productId: string;
  @IsInt() @Min(1) quantity: number;
}

export class CreateOrderDto {
  @IsInt() @Min(1) tableId: number;
  @IsArray() @ValidateNested({ each: true }) @Type(() => OrderLineDto)
  items: OrderLineDto[];
}
