import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';

export class ClaimReservationDto {
  @IsString()
  @MinLength(1)
  @MaxLength(32)
  reference: string;

  @IsEmail()
  email: string;

  @IsString()
  @MinLength(1)
  @MaxLength(30)
  phone: string;
}
