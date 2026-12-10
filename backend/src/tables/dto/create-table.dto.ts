import { IsIn, IsInt, Min } from 'class-validator';

export class CreateTableDto {
  @IsInt()
  @Min(1)
  tableNumber: number;

  @IsInt()
  @Min(1)
  capacity: number;

  @IsIn(['salle', 'terrasse', 'salon', 'Salle', 'Terrasse', 'Salon'])
  zone: string;
}
