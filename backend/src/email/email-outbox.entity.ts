import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

export type EmailOutboxStatus = 'pending' | 'sending' | 'sent' | 'failed' | 'disabled';

@Entity('email_outbox')
export class EmailOutboxEntity {
  @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
  id: number;

  @Column({ name: 'reservation_id', type: 'int', unsigned: true, nullable:true })
  reservationId: number | null;

  @Column({name:'order_id',type:'int',unsigned:true,nullable:true}) orderId: number | null;

  @Column({ name: "event_type", length: 20, default: "confirmee" })
  eventType: string;

  @Column({ name: "encrypted_payload", type: "text", nullable: true, select: false })
  encryptedPayload: string | null;

  @Column({ name: "next_attempt_at", type: "datetime", precision: 3, nullable: true })
  nextAttemptAt: Date | null;

  @Column({ length: 255 })
  recipient: string;

  @Column({ type: 'enum', enum: ['pending', 'sending', 'sent', 'failed', 'disabled'], default: 'pending' })
  status: EmailOutboxStatus;

  @Column({ type: 'smallint', unsigned: true, default: 0 })
  attempts: number;

  @Column({ name: 'provider_message_id', type: 'varchar', length: 255, nullable: true })
  providerMessageId: string | null;

  @Column({ name: 'last_error', type: 'text', nullable: true })
  lastError: string | null;

  @Column({ name: 'sent_at', type: 'datetime', nullable: true })
  sentAt: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
