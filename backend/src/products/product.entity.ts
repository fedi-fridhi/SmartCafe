import { Entity, PrimaryColumn, Column } from 'typeorm';

/**
 * Entité TypeORM mappée sur la table `products` de MySQL.
 *
 * Seul le nom du fichier image est stocké en base (ex: "espresso.jpg").
 * L'URL publique est reconstruite dans le service via PUBLIC_BASE_URL.
 */
@Entity('products')
export class ProductEntity {
  @PrimaryColumn({ type: 'varchar', length: 10 })
  id: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'varchar', length: 255 })
  description: string;

  @Column({ type: 'decimal', precision: 6, scale: 2 })
  price: number;

  @Column({ name: 'cost_price', type: 'decimal', precision: 6, scale: 2, nullable: true })
  costPrice: number | null;

  @Column({ type: 'enum', enum: ['cafes', 'boissons', 'patisseries'] })
  category: 'cafes' | 'boissons' | 'patisseries';

  @Column({ type: 'varchar', length: 255 })
  image: string;

  @Column({ type: 'boolean', default: false })
  bestseller: boolean;

  @Column({ type: 'boolean', default: true })
  available: boolean;

  // NULL = stock non suivi, 0 = rupture; les quantités sont validées dans une transaction SQL.
  @Column({ name: 'stock_quantity', type: 'int', unsigned: true, nullable: true, default: null })
  stockQuantity: number | null;

  @Column({ name: 'archived', type: 'boolean', default: false })
  archived: boolean;
}
