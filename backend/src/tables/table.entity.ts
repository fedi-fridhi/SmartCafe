import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

export type CafeTableStatus = 'libre' | 'occupee' | 'en_nettoyage' | 'reservee' | 'indisponible';
export type TableCleanliness = 'propre' | 'a_nettoyer' | 'nettoyage_en_cours';

@Entity('cafe_tables')
export class TableEntity {
  @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
  id: number;

  @Column({ name: 'table_number', type: 'int', unsigned: true, unique: true })
  tableNumber: number;

  @Column({ type: 'int', unsigned: true })
  capacity: number;

  @Column({ length: 100 })
  zone: string;

  @Column({ type: 'enum', enum: ['libre', 'occupee', 'en_nettoyage', 'reservee', 'indisponible'], default: 'libre' })
  status: CafeTableStatus;

  @Column({ type: 'enum', enum: ['propre', 'a_nettoyer', 'nettoyage_en_cours'], default: 'propre' })
  cleanliness: TableCleanliness;

  @Column({ name: 'occupied_since', type: 'datetime', precision: 3, nullable: true })
  occupiedSince: Date | null;

  // Placement dans le plan de salle, en pourcentage de la zone (0–100).
  @Column({ name: 'layout_x', type: 'int', unsigned: true, nullable: true }) layoutX: number | null;
  @Column({ name: 'layout_y', type: 'int', unsigned: true, nullable: true }) layoutY: number | null;
  @Column({ name: 'table_shape', type: 'enum', enum: ['ronde', 'rectangulaire'], default: 'rectangulaire' }) tableShape: 'ronde' | 'rectangulaire';

  @Column({ name: 'archived', type: 'boolean', default: false })
  archived: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
