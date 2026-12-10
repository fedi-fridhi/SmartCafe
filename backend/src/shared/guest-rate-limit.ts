import { HttpException, HttpStatus } from '@nestjs/common';
// Local single-instance limit. Use shared store before horizontal scaling.
const attempts = new Map<string, { count: number; until: number }>();
export function checkGuestAttempts(scope: string, key: string, max = 20, windowMs = 600_000): void {
  const now = Date.now();
  const id = `${scope}:${key}`;
  const saved = attempts.get(id);
  if (!saved || saved.until <= now) {
    if (attempts.size >= 20000) {
      for (const [k, v] of attempts) if (v.until <= now) attempts.delete(k);
      if (attempts.size >= 20000 && !attempts.has(id)) throw new HttpException('Trop de demandes. Réessayez plus tard.', HttpStatus.TOO_MANY_REQUESTS);
    }
    attempts.set(id, { count: 1, until: now + windowMs });
    return;
  }
  if (saved.count >= max) throw new HttpException('Trop de demandes. Réessayez plus tard.', HttpStatus.TOO_MANY_REQUESTS);
  saved.count += 1;
}

import { createHmac } from 'node:crypto';
import type { DataSource } from 'typeorm';
let sharedDb: Pick<DataSource,'transaction'|'query'>|undefined;
let lastCleanup=0;
/** Configure once after read-only schema preflight, before HTTP/WS traffic. */
export function configureGuestRateLimit(db:Pick<DataSource,'transaction'|'query'>|undefined){sharedDb=db;lastCleanup=0;}

/** Authoritative quota shared by all processes, independent of Redis availability.
 * The in-memory variant is only used by standalone tests/non-bootstrapped modules.
 * Database errors propagate: production must not silently reset its quotas.
 */
export async function checkSharedGuestAttempts(scope:string,key:string,max=20,windowMs=600_000){
 const db=sharedDb;
 if(!db){checkGuestAttempts(scope,key,max,windowMs);return;}
 const secret=process.env.JWT_SECRET;
 if(!secret)throw new Error('JWT_SECRET absent pour le contrôle des quotas');
 const digest=createHmac('sha256',secret).update(JSON.stringify(['guest-quota-v1',scope,key])).digest('hex');
 const count=await db.transaction(async manager=>{
  await manager.query(`INSERT INTO guest_rate_windows (key_hash,attempts,expires_at)
    VALUES (?,1,TIMESTAMPADD(MICROSECOND,?,UTC_TIMESTAMP(3)))
    ON DUPLICATE KEY UPDATE attempts=IF(expires_at<=UTC_TIMESTAMP(3),1,LEAST(attempts+1,1000000)),
    expires_at=IF(expires_at<=UTC_TIMESTAMP(3),VALUES(expires_at),expires_at)`,[digest,windowMs*1000]);
  const [row]=await manager.query('SELECT attempts FROM guest_rate_windows WHERE key_hash=? FOR UPDATE',[digest]);
  return Number(row.attempts);
 });
 if(Date.now()-lastCleanup>60_000){
  lastCleanup=Date.now();
  // Bounded maintenance outside the quota transaction, never a prerequisite for accepting a request.
  void db.query('DELETE FROM guest_rate_windows WHERE expires_at<=UTC_TIMESTAMP(3) ORDER BY expires_at LIMIT 1000').catch(()=>{});
 }
 if(!Number.isFinite(count)||count>max)throw new HttpException('Trop de demandes. Réessayez plus tard.',HttpStatus.TOO_MANY_REQUESTS);
}
