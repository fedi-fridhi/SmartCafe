import { Injectable, ForbiddenException, BadRequestException, HttpException, HttpStatus, ServiceUnavailableException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { EmailService } from '../email/email.service.js';
import type { UserEntity } from '../users/user.entity.js';
import { normalizeEmail, newVerificationCode, verificationHash, equalHash, requiresEmailVerification } from '../shared/security-utils.js';

@Injectable()
export class EmailVerificationService {
  constructor(@InjectDataSource() private readonly db: DataSource, private readonly email: EmailService) {}
  get required() { return requiresEmailVerification(process.env); }
  async isVerified(user: UserEntity): Promise<boolean> {
    if (!this.required) return true;
    const rows = await this.db.query('SELECT email, verified_at FROM user_email_verifications WHERE user_id=?', [user.id]);
    return !!rows[0]?.verified_at && normalizeEmail(rows[0].email) === normalizeEmail(user.email);
  }
  async assertVerified(user: UserEntity) {
    if (!await this.isVerified(user)) throw new ForbiddenException('Adresse e-mail non vérifiée. Demandez un code de vérification.');
  }
  private hash(id: number, email: string, code: string) {
    return verificationHash(process.env.JWT_SECRET ?? '', id, email, code);
  }
  async request(user: UserEntity) {
    if (!this.required) throw new BadRequestException('Vérification e-mail non activée');
    if (process.env.SMTP_ENABLED !== 'true') throw new ServiceUnavailableException('Service e-mail indisponible');
    const code = newVerificationCode();
    const address = normalizeEmail(user.email);
    const shouldSend = await this.db.transaction(async manager => {
      const users = await manager.query('SELECT email, active FROM users WHERE id=? FOR UPDATE', [user.id]);
      if (!users[0]?.active || normalizeEmail(users[0].email) !== address) throw new ForbiddenException('Compte indisponible');
      const rows = await manager.query('SELECT *, TIMESTAMPDIFF(SECOND,sent_at,UTC_TIMESTAMP(3)) AS since_sent, TIMESTAMPDIFF(SECOND,window_started_at,UTC_TIMESTAMP(3)) AS since_window FROM user_email_verifications WHERE user_id=? FOR UPDATE', [user.id]);
      const previous = rows[0];
      if (previous?.verified_at && normalizeEmail(previous.email) === address) return false;
      if (previous?.sent_at && Number(previous.since_sent) < 60) throw new HttpException('Attendez 60 secondes avant un nouvel envoi.', HttpStatus.TOO_MANY_REQUESTS);
      const newWindow = !previous?.window_started_at || Number(previous.since_window) >= 3600;
      const count = newWindow ? 1 : Number(previous.send_count) + 1;
      if (count > 5) throw new HttpException('Limite de cinq codes par heure atteinte.', HttpStatus.TOO_MANY_REQUESTS);
      await manager.query(`INSERT INTO user_email_verifications (user_id,email,verified_at,code_hash,expires_at,sent_at,window_started_at,send_count,failed_attempts)
        VALUES (?,?,NULL,?,DATE_ADD(UTC_TIMESTAMP(3),INTERVAL 10 MINUTE),UTC_TIMESTAMP(3),UTC_TIMESTAMP(3),?,0)
        ON DUPLICATE KEY UPDATE email=VALUES(email), verified_at=NULL, code_hash=VALUES(code_hash), expires_at=VALUES(expires_at), sent_at=VALUES(sent_at), window_started_at=IF(?,UTC_TIMESTAMP(3),window_started_at),send_count=VALUES(send_count),failed_attempts=0`, [user.id,address,this.hash(user.id,address,code),count,newWindow]);
      return true;
    });
    if (shouldSend) {
      try { await this.email.sendVerificationCode(address, code); }
      catch { throw new ServiceUnavailableException('Envoi impossible. Réessayez après le délai de sécurité.'); }
    }
    return {ok:true};
  }
  async verify(user: UserEntity, code: string) {
    if (!this.required) throw new BadRequestException('Vérification e-mail non activée');
    const address = normalizeEmail(user.email);
    const valid = await this.db.transaction(async manager => {
      const users = await manager.query('SELECT email, active FROM users WHERE id=? FOR UPDATE',[user.id]);
      if (!users[0]?.active || normalizeEmail(users[0].email) !== address) return false;
      const rows = await manager.query('SELECT *, (expires_at > UTC_TIMESTAMP(3)) AS unexpired FROM user_email_verifications WHERE user_id=? FOR UPDATE',[user.id]);
      const row = rows[0];
      if (!row || row.verified_at || !row.code_hash || !Number(row.unexpired) || Number(row.failed_attempts) >= 5 || normalizeEmail(row.email) !== address) return false;
      if (!equalHash(row.code_hash,this.hash(user.id,address,code))) {
        await manager.query('UPDATE user_email_verifications SET failed_attempts=failed_attempts+1 WHERE user_id=?',[user.id]);
        return false; // commit failed attempt before returning error
      }
      await manager.query('UPDATE user_email_verifications SET verified_at=UTC_TIMESTAMP(3),code_hash=NULL,expires_at=NULL WHERE user_id=?',[user.id]);
      return true;
    });
    if (!valid) throw new BadRequestException('Code incorrect, expiré ou déjà utilisé.');
    return {ok:true};
  }
}
