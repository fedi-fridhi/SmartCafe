import { IsEnum, IsIn, IsInt, IsOptional, Min, Max } from 'class-validator';
import type { CafeTableStatus } from '../table.entity.js';

export class UpdateTableDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  tableNumber?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  capacity?: number;

  @IsOptional()
  @IsIn(['salle', 'terrasse', 'salon', 'Salle', 'Terrasse', 'Salon'])
  zone?: string;

  @IsOptional()
  @IsEnum(['libre', 'occupee', 'en_nettoyage', 'reservee', 'indisponible'])
  status?: CafeTableStatus;

  @IsOptional() @IsInt() @Min(0) @Max(100)
  layoutX?: number;
  @IsOptional() @IsInt() @Min(0) @Max(100)
  layoutY?: number;
  @IsOptional() @IsIn(['ronde', 'rectangulaire'])
  tableShape?: 'ronde' | 'rectangulaire';
}
