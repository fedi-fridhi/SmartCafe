import { Matches } from 'class-validator';
import { LoginDto } from './login.dto.js';
export class VerifyEmailDto extends LoginDto {
  @Matches(/^\d{6}$/, {message:'Le code doit contenir 6 chiffres'})
  code: string;
}
