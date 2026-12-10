import { IsEmail, IsISO8601, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

export class UpdateReservationDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(100) visitorName?: string;
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @IsISO8601() startsAt?: string;
  @IsOptional() @IsInt() @Min(1) @Max(30) partySize?: number;
  @IsOptional() @IsInt() @Min(1) tableId?: number;
  @IsOptional() @IsInt() @Min(1) @Max(480) durationMinutes?: number;
}
