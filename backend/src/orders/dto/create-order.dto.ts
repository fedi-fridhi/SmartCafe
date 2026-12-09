import { IsInt, IsArray, IsString, IsOptional, ValidateNested, Min, ArrayMinSize, ArrayMaxSize, Max, MaxLength, MinLength, IsUUID, Matches } from 'class-validator';
import type {DrinkOption} from '../order-options.js';
import { Type } from 'class-transformer';

class OrderLineDto {
  @IsString() @MaxLength(100) @MinLength(1) productId: string;
  @IsInt() @Min(1) @Max(99) quantity: number;
  @IsOptional() @IsString() @Matches(/^(standard|lait_avoine|caramel|chocolat|flavor:[1-9]\d{0,9})$/) option?: DrinkOption;
}

export class CreateOrderDto {
  @IsOptional() @IsUUID() requestKey?: string;
  @IsOptional() @IsString() @Matches(/^[A-HJ-NP-Z2-9]{16}$/) tableCode?: string;
  @IsOptional() @IsString() @MinLength(5) @MaxLength(200) largeOrderReason?: string;
  @IsOptional() @IsString() @MinLength(2) @MaxLength(100) guestName?: string;
  @IsInt() @Min(1) tableId: number;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(50) @ValidateNested({ each: true }) @Type(() => OrderLineDto)
  items: OrderLineDto[];
}
