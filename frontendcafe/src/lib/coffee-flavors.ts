import type { CoffeeFlavor, DrinkOption } from "@/services/api";
export function flavorsForProduct(
  flavors: CoffeeFlavor[],
  product: { id: string; category: string },
) {
  return product.category === "cafes"
    ? flavors.filter((f) => f.active && f.productIds.includes(product.id))
    : [];
}
export const flavorKey = (id: number): DrinkOption => `flavor:${id}`;
export function selectedFlavor(
  flavors: CoffeeFlavor[],
  product: { id: string; category: string },
  option: DrinkOption = "standard",
) {
  return flavorsForProduct(flavors, product).find((f) => flavorKey(f.id) === option);
}
