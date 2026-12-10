import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/** Persistent manager events. Unique eventKey prevents duplicate notifications on retries. */
@Entity('notifications')
@Index('uq_notifications_event_key', ['eventKey'], { unique: true })
export class NotificationEntity {
  @PrimaryGeneratedColumn({ type: 'int', unsigned: true }) id: number;
  @Column({ name: 'event_key', length: 100 }) eventKey: string;
  @Column({ length: 35 }) kind: string;
  @Column({ length: 180 }) title: string;
  @Column({ type: 'text' }) message: string;
  @Column({ name: 'recipient_user_id', type: 'int', unsigned: true, nullable: true }) recipientUserId: number | null;
  @Column({ name: 'recipient_role', type: 'varchar', length: 20, nullable: true }) recipientRole: 'gerant' | 'barista' | 'serveur' | null;
  @Column({ name: 'resource_id', type: 'int', unsigned: true, nullable: true }) resourceId: number | null;
  @Column({ name: 'read_at', type: 'datetime', nullable: true }) readAt: Date | null;
  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
}
