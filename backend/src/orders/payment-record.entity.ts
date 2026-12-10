import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('payment_records')
@Index('ix_payment_order', ['orderId'])
export class PaymentRecordEntity {
  @PrimaryGeneratedColumn({ type: 'int', unsigned: true }) id: number;
  @Column({ name: 'order_id', type: 'int', unsigned: true }) orderId: number;
  @Column({ type: 'decimal', precision: 8, scale: 2 }) amount: number;
  @Column({ type:'decimal',precision:8,scale:2,default:0 }) tip: number;
  @Column({ type: 'enum', enum: ['payment','refund'], default: 'payment' }) kind: 'payment' | 'refund';
  @Column({ length: 20 }) method: 'especes' | 'carte_sur_place' | 'carte_sandbox';
  @Column({ name: 'recorded_by', type: 'int', unsigned: true }) recordedBy: number;
  @Column({name:'cash_received',type:'decimal',precision:8,scale:2,nullable:true}) cashReceived:number|null;
  @Column({name:'cash_change',type:'decimal',precision:8,scale:2,nullable:true}) cashChange:number|null;
  @Column({ name:'recorded_by_name',type:'varchar',length:100,nullable:true }) recordedByName: string | null;
  @Column({ name: 'request_key', type: 'varchar', length: 36, nullable: true, unique: true }) requestKey: string | null;
  @Column({ name: 'tpe_reference', type: 'varchar', length: 80, nullable: true }) tpeReference: string | null;
  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
}
