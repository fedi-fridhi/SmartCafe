import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

export type OrderStatus = 'en_attente' | 'acceptee' | 'en_preparation' | 'prete' | 'servie' | 'payee' | 'annulee';
export type PaymentStatus = 'non_paye' | 'partiel' | 'paye' | 'rembourse';

@Entity('orders')
export class OrderEntity {
  @PrimaryGeneratedColumn({ type: 'int', unsigned: true }) id: number;
  @Column({ length: 32, unique: true }) reference: string;
  @Column({ name: 'table_id', type: 'int', unsigned: true }) tableId: number;
  @Column({ name: 'server_id', type: 'int', unsigned: true, nullable: true }) serverId: number | null;
  @Column({ name: 'client_id', type: 'int', unsigned: true, nullable: true }) clientId: number | null;
  @Column({ type: 'enum', enum: ['en_attente', 'acceptee', 'en_preparation', 'prete', 'servie', 'payee', 'annulee'], default: 'en_attente' }) status: OrderStatus;
  @Column({ type: 'decimal', precision: 8, scale: 2, default: 0 }) total: number;
  @Column({ name: 'guest_name', type: 'varchar', length: 100, nullable: true }) guestName: string | null;
  @Column({ name: 'guest_tracking_hash', type: 'char', length: 64, nullable: true, select: false }) guestTrackingHash: string | null;
  @Column({ name: 'payment_status', type: 'enum', enum: ['non_paye', 'partiel', 'paye', 'rembourse'], default: 'non_paye' }) paymentStatus: PaymentStatus;
  @Column({name:'occupancy_started_at',type:'datetime',precision:3,nullable:true}) occupancyStartedAt: Date | null;
  @Column({name:'served_at',type:'datetime',precision:3,nullable:true}) servedAt: Date | null;
  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
  @UpdateDateColumn({ name: 'updated_at' }) updatedAt: Date;
}
