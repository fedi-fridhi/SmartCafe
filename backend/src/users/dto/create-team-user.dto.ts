import { IsIn, IsOptional } from 'class-validator';
import { CreateUserDto } from './create-user.dto.js';
export class CreateTeamUserDto extends CreateUserDto {
  @IsOptional() @IsIn(['serveur','barista'])
  role?: 'serveur' | 'barista';
}
