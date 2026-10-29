import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

export type OrderStatus = 'en_attente' | 'en_preparation' | 'servie' | 'payee' | 'annulee';

@Entity('orders')
export class OrderEntity {
  @PrimaryGeneratedColumn({ type: 'int', unsigned: true }) id: number;
  @Column({ length: 32, unique: true }) reference: string;
  @Column({ name: 'table_id', type: 'int', unsigned: true }) tableId: number;
  @Column({ name: 'server_id', type: 'int', unsigned: true, nullable: true }) serverId: number | null;
  @Column({ name: 'client_id', type: 'int', unsigned: true, nullable: true }) clientId: number | null;
  @Column({ type: 'enum', enum: ['en_attente', 'en_preparation', 'servie', 'payee', 'annulee'], default: 'en_attente' }) status: OrderStatus;
  @Column({ type: 'decimal', precision: 8, scale: 2, default: 0 }) total: number;
  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
  @UpdateDateColumn({ name: 'updated_at' }) updatedAt: Date;
}
