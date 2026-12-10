import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

export type ReservationStatus = 'en_attente' | 'confirmee' | 'refusee' | 'annulee' | 'terminee';

@Entity('reservations')
export class ReservationEntity {
  @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
  id: number;

  @Column({ length: 32, unique: true })
  reference: string;

  @Column({ name: 'visitor_name', length: 100 })
  visitorName: string;

  @Column({ length: 255 })
  email: string;

  // Ancienne colonne conservée pour compatibilité avec les réservations historiques.
  @Column({ type: 'varchar', length: 30, nullable: true })
  phone: string | null;

  @Column({ name: 'starts_at', type: 'datetime' })
  startsAt: Date;

  @Column({ name: 'duration_minutes', type: 'smallint', unsigned: true, default: 90 })
  durationMinutes: number;

  @Column({ name: 'party_size', type: 'smallint', unsigned: true })
  partySize: number;

  @Column({ name: 'table_id', type: 'int', unsigned: true })
  tableId: number;

  @Column({ type: 'enum', enum: ['en_attente', 'confirmee', 'refusee', 'annulee', 'terminee'], default: 'en_attente' })
  status: ReservationStatus;

  @Column({ name: 'guest_claim_hash', type: 'char', length: 64, nullable: true })
  guestClaimHash: string | null;

  @Column({ name: 'client_id', type: 'int', unsigned: true, nullable: true })
  clientId: number | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
