import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
} from 'typeorm';

export type UserRole = 'gerant' | 'serveur' | 'client' | 'admin' | 'barista';

/**
 * Entité TypeORM mappée sur la table `users`.
 * Le champ passwordHash n'est jamais renvoyé dans les réponses API (filtré dans UsersService).
 */
@Entity('users')
export class UserEntity {
  @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
  id: number;

  @Column({ unique: true, length: 255 })
  email: string;

  @Column({ length: 100 })
  name: string;

  @Column({ name: 'password_hash', length: 255 })
  passwordHash: string;

  @Column({ type: 'enum', enum: ['gerant', 'serveur', 'client','admin','barista'], default: 'serveur' })
  role: UserRole;

  @Column({ type: 'boolean', default: true })
  active: boolean;

  @Column({name:'session_version',type:'int',unsigned:true,default:0})
  sessionVersion?: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
