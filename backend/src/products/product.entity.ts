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

  @Column({ type: 'enum', enum: ['cafes', 'boissons', 'patisseries'] })
  category: 'cafes' | 'boissons' | 'patisseries';

  @Column({ type: 'varchar', length: 255 })
  image: string;

  @Column({ type: 'boolean', default: false })
  bestseller: boolean;

  @Column({ type: 'boolean', default: true })
  available: boolean;
}
