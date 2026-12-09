import type { JwtService } from '@nestjs/jwt';
import type { DataSource } from 'typeorm';
import type { EmailVerificationService } from '../auth/email-verification.service.js';
import type { JwtPayload } from '../auth/jwt-cookie.guard.js';
import { isRevoked } from '../auth/session-revocation.js';
import { UserEntity } from '../users/user.entity.js';

/** Recheck current permissions, not just the JWT revocation list. */
export async function currentSocketUser(db:DataSource,jwt:JwtService,verification:EmailVerificationService,token:string) {
 const payload=jwt.verify<JwtPayload & {exp:number}>(token);
 if(await isRevoked(db,token)) throw new Error('Session révoquée');
 const user=await db.getRepository(UserEntity).findOneBy({id:payload.sub});
 if(!user?.active||user.email!==payload.email||user.role!==payload.role||Number(user.sessionVersion??0)!==Number(payload.sv??0)||!await verification.isVerified(user)) throw new Error('Session invalide');
 return {id:user.id,role:user.role,email:user.email,expires:payload.exp*1000};
}
