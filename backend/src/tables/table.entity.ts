import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

export type CafeTableStatus = 'libre' | 'occupee' | 'en_nettoyage' | 'reservee' | 'indisponible';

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

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
