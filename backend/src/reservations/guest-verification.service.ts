import { Injectable, BadRequestException, HttpException, HttpStatus, ServiceUnavailableException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { createHash, randomBytes } from 'node:crypto';
import { EmailService } from '../email/email.service.js';
import { equalHash, normalizeEmail, newVerificationCode, verificationHash, requiresEmailVerification } from '../shared/security-utils.js';

@Injectable()
export class GuestVerificationService {
  constructor(@InjectDataSource() private readonly db: DataSource, private readonly email: EmailService) {}
  get required() { return process.env.NODE_ENV !== 'test' || requiresEmailVerification(process.env); }
  private hash(address: string, code: string) { return verificationHash(process.env.JWT_SECRET ?? '', 0, address, code); }
  private proofHash(proof: string) { return createHash('sha256').update(proof).digest('hex'); }
  private async assertGuestAddress(manager:EntityManager,address:string) {
    const [existing] = await manager.query("SELECT id,role FROM users WHERE email=? LIMIT 1 FOR UPDATE",[address]);
    if(existing) throw new BadRequestException(existing.role==='client'?"Cette adresse appartient à un compte client. Connectez-vous à votre compte.":"Cette adresse est réservée au personnel. Utilisez une adresse personnelle.");
  }
  async request(input: string) {
    if (!this.required) throw new BadRequestException('Vérification e-mail non activée');
    if (process.env.SMTP_ENABLED !== 'true') throw new ServiceUnavailableException('Service e-mail indisponible');
    const address = normalizeEmail(input), code = newVerificationCode();
    await this.db.transaction(async manager => {
      await this.assertGuestAddress(manager,address);
      await manager.query('INSERT IGNORE INTO guest_email_verifications (email) VALUES (?)',[address]);
      const [row] = await manager.query('SELECT *,TIMESTAMPDIFF(SECOND,sent_at,UTC_TIMESTAMP(3)) AS since_sent,TIMESTAMPDIFF(SECOND,window_started_at,UTC_TIMESTAMP(3)) AS since_window FROM guest_email_verifications WHERE email=? FOR UPDATE',[address]);
      if (row.sent_at && Number(row.since_sent)<60) throw new HttpException('Attendez 60 secondes avant un nouvel envoi.',HttpStatus.TOO_MANY_REQUESTS);
      const newWindow = !row.window_started_at || Number(row.since_window)>=3600;
      const count = newWindow ? 1 : Number(row.send_count)+1;
      if (count>5) throw new HttpException('Limite de cinq codes par heure atteinte.',HttpStatus.TOO_MANY_REQUESTS);
      await manager.query(`UPDATE guest_email_verifications SET code_hash=?,code_expires_at=DATE_ADD(UTC_TIMESTAMP(3),INTERVAL 10 MINUTE),sent_at=UTC_TIMESTAMP(3),window_started_at=IF(?,UTC_TIMESTAMP(3),window_started_at),send_count=?,failed_attempts=0,proof_hash=NULL,proof_expires_at=NULL WHERE email=?`,[this.hash(address,code),newWindow,count,address]);
    });
    try { await this.email.sendVerificationCode(address,code); }
    catch { throw new ServiceUnavailableException('Envoi impossible. Réessayez après le délai de sécurité.'); }
    return {ok:true};
  }
  async verify(input:string,code:string) {
    if (!this.required) throw new BadRequestException('Vérification e-mail non activée');
    const address=normalizeEmail(input), proof=randomBytes(32).toString('hex');
    const valid=await this.db.transaction(async manager=>{
      await this.assertGuestAddress(manager,address);
      const [row]=await manager.query('SELECT *, (code_expires_at>UTC_TIMESTAMP(3)) AS unexpired FROM guest_email_verifications WHERE email=? FOR UPDATE',[address]);
      if (!row?.code_hash || !Number(row.unexpired) || Number(row.failed_attempts)>=5) return false;
      if (!equalHash(row.code_hash,this.hash(address,code))) {
        await manager.query('UPDATE guest_email_verifications SET failed_attempts=failed_attempts+1 WHERE email=?',[address]);
        return false;
      }
      await manager.query('UPDATE guest_email_verifications SET code_hash=NULL,code_expires_at=NULL,proof_hash=?,proof_expires_at=DATE_ADD(UTC_TIMESTAMP(3),INTERVAL 15 MINUTE) WHERE email=?',[this.proofHash(proof),address]);
      return true;
    });
    if (!valid) throw new BadRequestException('Code incorrect, expiré ou déjà utilisé.');
    return {proof};
  }
  /** Consume in the booking transaction: a failed booking does not consume the grant. */
  async consume(manager:EntityManager,input:string,proof?:string) {
    const address=normalizeEmail(input);
    await this.assertGuestAddress(manager,address);
    if (!this.required) return;
    if (!proof || !/^[a-f0-9]{64}$/.test(proof)) throw new BadRequestException('Vérifiez votre adresse e-mail avant de réserver.');
    const [row]=await manager.query('SELECT proof_hash,(proof_expires_at>UTC_TIMESTAMP(3)) AS unexpired FROM guest_email_verifications WHERE email=? FOR UPDATE',[address]);
    if (!row?.proof_hash || !Number(row.unexpired) || !equalHash(row.proof_hash,this.proofHash(proof))) throw new BadRequestException('Vérification e-mail expirée ou déjà utilisée.');
    await manager.query('UPDATE guest_email_verifications SET proof_hash=NULL,proof_expires_at=NULL WHERE email=?',[address]);
  }
}
