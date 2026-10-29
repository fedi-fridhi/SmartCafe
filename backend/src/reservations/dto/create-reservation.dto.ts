import { IsEmail, IsISO8601, IsInt, IsOptional, IsString, Matches, MaxLength, Min, MinLength } from 'class-validator';

export class CreateReservationDto {
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  visitorName: string;

  @IsEmail()
  email: string;

  @Matches(/^\+?[1-9]\d{7,14}$/, { message: 'Numéro de téléphone invalide' })
  phone: string;

  @IsISO8601()
  startsAt: string;

  @IsInt()
  @Min(1)
  partySize: number;

  @IsInt()
  @Min(1)
  tableId: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  durationMinutes?: number;
}
