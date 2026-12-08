import { IsString, Matches, MaxLength, MinLength } from 'class-validator';
export class GuestTrackDto {
  @IsString() @MinLength(2) @MaxLength(100) guestName: string;
  // Compatibilité des anciens codes hexadécimaux de 64 caractères.
  @IsString() @Matches(/^(?:[a-fA-F0-9]{64}|[A-HJ-NP-Za-hj-np-z2-9]{10})$/) trackingToken: string;
}
