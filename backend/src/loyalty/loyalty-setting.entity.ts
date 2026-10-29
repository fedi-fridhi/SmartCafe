import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

@Entity('loyalty_settings')
export class LoyaltySettingEntity {
  @PrimaryColumn({ type: 'tinyint', unsigned: true }) id: number;
  @Column({ name: 'points_per_dt', type: 'decimal', precision: 8, scale: 2, default: 1 }) pointsPerDt: number;
  @UpdateDateColumn({ name: 'updated_at' }) updatedAt: Date;
}
