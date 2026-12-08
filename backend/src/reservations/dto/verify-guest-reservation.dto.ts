import { IsString, Matches, MaxLength, MinLength } from 'class-validator';

/** Le visiteur s'identifie avec son nom complet et son code privé. */
export class VerifyGuestReservationDto {
  @IsString() @MinLength(2) @MaxLength(100)
  visitorName: string;

  @IsString() @Matches(/^(?:[a-fA-F0-9]{10}|[A-HJ-NP-Za-hj-np-z2-9]{10})$/)
  code: string;
}
