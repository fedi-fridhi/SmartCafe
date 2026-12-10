import { describe, it, expect } from '@jest/globals';
import { NotFoundException } from '@nestjs/common';
import { ProductsService } from './products.service.js';
import type { ProductEntity } from './product.entity.js';

/** Fake rows matching what the database would return. */
const fakeRows: ProductEntity[] = [
  { id: 'p1', name: 'Espresso signature', description: "Arabica d'Éthiopie, notes de cacao", price: 2.5,  costPrice: 0.8, category: 'cafes',       image: 'espresso.jpg',   bestseller: true,  available: true, stockQuantity: null, archived: false },
  { id: 'p2', name: 'Flat white',         description: 'Double ristretto, lait velouté',      price: 4.2,  costPrice: 1.2, category: 'cafes',       image: 'hero.jpg',       bestseller: true,  available: true, stockQuantity: null, archived: false },
  { id: 'p3', name: 'Cappuccino',         description: 'Mousse de lait onctueuse',             price: 3.8,  costPrice: 1.0, category: 'cafes',       image: 'hero.jpg',       bestseller: false, available: true, stockQuantity: null, archived: false },
  { id: 'p4', name: 'Latte caramel glacé',description: 'Espresso, lait froid, caramel maison', price: 5.2,  costPrice: 1.5, category: 'boissons',    image: 'boisson.jpg',    bestseller: true,  available: true, stockQuantity: null, archived: false },
  { id: 'p5', name: 'Chocolat chaud',     description: 'Cacao 70 %, crème légère',             price: 4.5,  costPrice: 1.1, category: 'boissons',    image: 'boisson.jpg',    bestseller: false, available: true, stockQuantity: null, archived: false },
  { id: 'p6', name: 'Croissant pur beurre', description: 'Feuilletage du matin',               price: 1.9,  costPrice: 0.6, category: 'patisseries', image: 'patisserie.jpg', bestseller: true,  available: true, stockQuantity: null, archived: false },
  { id: 'p7', name: 'Pain au chocolat',   description: 'Deux barres de chocolat noir',         price: 2.1,  costPrice: 0.7, category: 'patisseries', image: 'patisserie.jpg', bestseller: false, available: true, stockQuantity: null, archived: false },
];

/**
 * Stub minimal du Repository TypeORM.
 * On utilise des fonctions directes (pas jest.fn()) pour éviter les conflits
 * de typage entre @jest/globals et les surcharges TypeORM.
 */
const mockRepo = {
  find: (): Promise<ProductEntity[]> => Promise.resolve(fakeRows),
  findOneBy: ({ id }: { id: string }): Promise<ProductEntity | null> => {
    const row = fakeRows.find((r) => r.id === id) ?? null;
    return Promise.resolve(row);
  },
};

describe('ProductsService', () => {
  const service = new ProductsService(mockRepo as any);

  it('returns all 7 products from the database', async () => {
    const products = await service.findAll();
    expect(products.length).toBe(7);
    expect(products[0]?.id).toBe('p1');
  });

  it('returns one product by id', async () => {
    const product = await service.findOne('p1');
    expect(product.name).toBe('Espresso signature');
  });

  it('throws NotFoundException for an unknown id', async () => {
    await expect(service.findOne('inconnu')).rejects.toThrow(NotFoundException);
  });

  it('reconstructs the full image URL', async () => {
    const product = await service.findOne('p1');
    expect(product.image).toContain('/images/espresso.jpg');
  });
});
