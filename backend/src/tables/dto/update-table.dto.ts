import { IsEnum, IsIn, IsInt, IsOptional, Min } from 'class-validator';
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
  @IsIn(['salle', 'terrasse'])
  zone?: string;

  @IsOptional()
  @IsEnum(['libre', 'occupee', 'en_nettoyage', 'reservee', 'indisponible'])
  status?: CafeTableStatus;
}
