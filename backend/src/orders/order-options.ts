/** Suppléments validés par le backend, jamais par un prix fourni par le client. */
export const drinkOptions = {
  standard: { label: '', surchargeCents: 0 },
  lait_avoine: { label: 'Lait d’avoine', surchargeCents: 80 },
  caramel: { label: 'Caramel', surchargeCents: 70 },
  chocolat: { label: 'Chocolat', surchargeCents: 90 },
} as const;

export type LegacyDrinkOption = keyof typeof drinkOptions;
export type DrinkOption = LegacyDrinkOption | `flavor:${number}`;
export function isDrinkOption(value:unknown):value is DrinkOption {return typeof value==='string'&&(/^(standard|lait_avoine|caramel|chocolat)$/.test(value)||(/^flavor:[1-9]\d{0,9}$/.test(value)&&Number(value.slice(7))<=4294967295));}
export type CoffeeOptionRow={id:number;name:string;price:number|string;productId:string;legacyKey:string|null};
export function resolveCoffeeOption(rows:CoffeeOptionRow[],productId:string,option:DrinkOption){return rows.find(row=>row.productId===productId&&(option===`flavor:${row.id}`||option===row.legacyKey));}
export function priceWithOption(basePrice: number, option: LegacyDrinkOption = 'standard'): number {
  if (!Number.isFinite(basePrice) || basePrice < 0) throw new Error('Prix du produit invalide');
  return (Math.round(basePrice * 100) + drinkOptions[option].surchargeCents) / 100;
}
