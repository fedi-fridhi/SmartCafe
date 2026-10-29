import { IsNumber, Min } from 'class-validator';

export class UpdateLoyaltySettingDto {
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01)
  pointsPerDt: number;
}
