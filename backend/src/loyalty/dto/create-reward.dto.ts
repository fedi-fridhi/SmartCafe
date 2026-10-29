import { IsInt, IsString, MaxLength, Min, MinLength } from 'class-validator';

export class CreateRewardDto {
  @IsString() @MinLength(1) @MaxLength(100) name: string;
  @IsString() @MaxLength(500) description: string;
  @IsInt() @Min(1) pointsCost: number;
}
