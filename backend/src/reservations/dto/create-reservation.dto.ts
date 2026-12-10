import { IsEmail, IsISO8601, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength, Matches } from 'class-validator';

export class CreateReservationDto {
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  visitorName: string;

  @IsEmail() @MaxLength(255)
  email: string;

  @IsOptional() @IsString() @MaxLength(30)
  phone?: string;

  @IsOptional() @Matches(/^[a-f0-9]{64}$/)
  emailProof?: string;

  @IsISO8601()
  startsAt: string;

  @IsInt()
  @Min(1)
  @Max(30)
  partySize: number;

  @IsInt()
  @Min(1)
  tableId: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(480)
  durationMinutes?: number;
}
