import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

export type TpePaymentMethod = 'CASH' | 'CARD_TPE';
export type TpePaymentStatus = 'PENDING' | 'COMPLETED' | 'FAILED' | 'CANCELLED' | 'REFUNDED';

@Entity('tpe_payment_requests')
@Index('ix_tpe_order_status', ['orderId', 'status'])
@Index('ix_tpe_status_created', ['status', 'createdAt'])
export class TpePaymentEntity {
  @PrimaryGeneratedColumn({ type: 'int', unsigned: true }) id: number;
  @Column({ length: 36, unique: true }) reference: string;
  @Column({ name: 'order_id', type: 'int', unsigned: true }) orderId: number;
  @Column({ name: 'table_id', type: 'int', unsigned: true }) tableId: number;
  @Column({ name: 'requested_by_user_id', type: 'int', unsigned: true, nullable: true }) requestedByUserId: number | null;
  @Column({ name: 'confirmed_by_user_id', type: 'int', unsigned: true, nullable: true }) confirmedByUserId: number | null;
  @Column({ type: 'enum', enum: ['CASH', 'CARD_TPE'] }) method: TpePaymentMethod;
  @Column({ name: 'initial_amount', type: 'decimal', precision: 8, scale: 2 }) initialAmount: number;
  @Column({ name: 'discount_amount', type: 'decimal', precision: 8, scale: 2, default: 0 }) discountAmount: number;
  @Column({ name: 'tip_amount', type: 'decimal', precision: 8, scale: 2, default: 0 }) tipAmount: number;
  @Column({ name: 'total_amount', type: 'decimal', precision: 8, scale: 2 }) totalAmount: number;
  @Column({ name: 'tpe_reference', type: 'varchar', length: 80, nullable: true }) tpeReference: string | null;
  @Column({ type: 'enum', enum: ['PENDING', 'COMPLETED', 'FAILED', 'CANCELLED', 'REFUNDED'], default: 'PENDING' }) status: TpePaymentStatus;
  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
  @Column({ name: 'confirmed_at', type: 'datetime', nullable: true }) confirmedAt: Date | null;
}
