import { IsIn, IsNumber, IsOptional, IsString, Matches, Max, Min } from 'class-validator';
/** Records money ALREADY received in person; never initiates a bank charge. */
export class RecordPaymentDto {
  @IsIn(['especes', 'carte_sur_place'])
  method: 'especes' | 'carte_sur_place';
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(999999)
  amount?: number;

  @IsOptional() @IsNumber({maxDecimalPlaces:2}) @Min(0) @Max(999999)
  tip?: number;

  @IsOptional() @IsNumber({maxDecimalPlaces:2}) @Min(0) @Max(999999.99)
  cashReceived?:number;

  /** Clé unique d'une tentative d'encaissement : une reprise réseau ne crée pas de deuxième reçu. */
  @IsString() @Matches(/^[a-f0-9-]{36}$/i)
  requestKey: string;
}
