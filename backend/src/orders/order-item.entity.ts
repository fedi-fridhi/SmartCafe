import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity('order_items')
export class OrderItemEntity {
  @PrimaryGeneratedColumn({ type: 'int', unsigned: true }) id: number;
  @Column({ name: 'order_id', type: 'int', unsigned: true }) orderId: number;
  @Column({ name: 'product_id', length: 10 }) productId: string;
  @Column({ name: 'product_name', length: 100 }) productName: string;
  @Column({ name: 'flavor_name', type: 'varchar', length: 40, nullable: true }) flavorName: string | null;
  @Column({ name: 'flavor_price', type: 'decimal', precision: 6, scale: 2, nullable: true }) flavorPrice: number | null;
  @Column({ name: 'unit_price', type: 'decimal', precision: 6, scale: 2 }) unitPrice: number;
  @Column({ name: 'unit_cost', type: 'decimal', precision: 6, scale: 2, nullable: true }) unitCost: number | null;
  @Column({ type: 'int', unsigned: true }) quantity: number;
  @Column({ name: 'line_total', type: 'decimal', precision: 8, scale: 2 }) lineTotal: number;
}
