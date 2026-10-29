import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity('loyalty_transactions')
export class LoyaltyTransactionEntity {
  @PrimaryGeneratedColumn({ type: 'int', unsigned: true }) id: number;
  @Column({ name: 'client_id', type: 'int', unsigned: true }) clientId: number;
  @Column({ name: 'points_delta', type: 'int' }) pointsDelta: number;
  @Column({ length: 100 }) reason: string;
  @Column({ name: 'order_id', type: 'int', unsigned: true, nullable: true, unique: true }) orderId: number | null;
  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
}
