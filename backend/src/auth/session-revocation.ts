import { createHash } from 'node:crypto';
import type { DataSource, EntityManager } from 'typeorm';
import type { JwtService } from '@nestjs/jwt';
const tokenHash=(token:string)=>createHash('sha256').update(token).digest('hex');
export async function isRevoked(db:DataSource|EntityManager,token:string){const rows=await db.query('SELECT 1 FROM revoked_auth_sessions WHERE token_hash=? AND expires_at>UTC_TIMESTAMP(3)',[tokenHash(token)]);return rows.length>0;}
export async function revokeAuthSession(db:DataSource|EntityManager,jwt:JwtService,token:unknown){if(typeof token!=='string')return;let payload:{exp:number};try{payload=jwt.verify(token);}catch{return;}if(!Number.isFinite(payload.exp)||payload.exp*1000<=Date.now())return;
 await db.query('DELETE FROM revoked_auth_sessions WHERE expires_at<=UTC_TIMESTAMP(3) LIMIT 100');
 await db.query('INSERT IGNORE INTO revoked_auth_sessions(token_hash,expires_at) VALUES (?,?)',[tokenHash(token),new Date(payload.exp*1000)]);
}
