/** Suppléments validés par le backend, jamais par un prix fourni par le client. */
export const drinkOptions = {
  standard: { label: '', surchargeCents: 0 },
  lait_avoine: { label: 'Lait d’avoine', surchargeCents: 80 },
  caramel: { label: 'Caramel', surchargeCents: 70 },
  chocolat: { label: 'Chocolat', surchargeCents: 90 },
} as const;

export type DrinkOption = keyof typeof drinkOptions;
export function priceWithOption(basePrice: number, option: DrinkOption = 'standard'): number {
  if (!Number.isFinite(basePrice) || basePrice < 0) throw new Error('Prix du produit invalide');
  return (Math.round(basePrice * 100) + drinkOptions[option].surchargeCents) / 100;
}
