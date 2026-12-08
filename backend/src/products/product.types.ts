export type ProductCategory = 'cafes' | 'boissons' | 'patisseries';

/** Aligné sur frontendcafe/src/data/mock.ts — interface Product. */
export interface Product {
  id: string;
  name: string;
  description: string;
  price: number;
  costPrice?: number | null;
  category: ProductCategory;
  image: string;
  bestseller?: boolean;
  available: boolean;
  stockQuantity: number | null;
}
