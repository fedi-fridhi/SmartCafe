import { IsEmail, MaxLength, Matches } from 'class-validator';
import { Transform } from 'class-transformer';
export class GuestEmailDto {
  @Transform(({value})=>typeof value==='string'?value.trim().toLowerCase():value)
  @IsEmail() @MaxLength(255) email:string;
}
export class VerifyGuestEmailDto extends GuestEmailDto {
  @Matches(/^\d{6}$/) code:string;
}
export class GuestReferenceDto {
  @Matches(/^SC-[A-Fa-f0-9]{10}$/) reference:string;
  @Matches(/^(?:[a-fA-F0-9]{10}|[A-HJ-NP-Za-hj-np-z2-9]{10})$/) code:string;
}
