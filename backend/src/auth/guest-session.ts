import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import type { Request, Response } from 'express';
import type { DataSource, EntityManager } from 'typeorm';
export const guestCookie = (kind:'booking'|'order'|'approval')=>`smartcafe_guest_${kind}_session`;
export const sessionCookieOptions=()=>({httpOnly:true,sameSite:'lax' as const,secure:process.env.NODE_ENV==='production' && !(process.env.SMARTCAFE_HTTP_DEMO==='true' && /^http:\/\/[A-Za-z0-9.-]+\.us-east-1\.elb\.amazonaws\.com$/.test(process.env.PUBLIC_APP_URL??'')),path:'/'});
const digest=(value:string)=>createHash('sha256').update(value).digest('hex');
function key(){const secret=process.env.JWT_SECRET;if(!secret)throw new Error('JWT_SECRET absent');return createHash('sha256').update('guest-session-v1:'+secret).digest();}
export function sealGuestScope(value:unknown){const iv=randomBytes(12);const cipher=createCipheriv('aes-256-gcm',key(),iv);const encrypted=Buffer.concat([cipher.update(JSON.stringify(value),'utf8'),cipher.final()]);return Buffer.concat([iv,cipher.getAuthTag(),encrypted]).toString('base64');}
export function openGuestScope(value:string){const b=Buffer.from(value,'base64');const cipher=createDecipheriv('aes-256-gcm',key(),b.subarray(0,12));cipher.setAuthTag(b.subarray(12,28));return JSON.parse(Buffer.concat([cipher.update(b.subarray(28)),cipher.final()]).toString('utf8'));}
export async function clearGuestSession(db:DataSource|EntityManager,req:Request,res:Response,kind?:'booking'|'order'|'approval'){
 if(!kind){const access=req.cookies?.smartcafe_table_access;if(typeof access==='string'&&/^[A-HJ-NP-Z2-9]{16}$/.test(access))await db.query('UPDATE table_email_access SET token_hash=NULL WHERE token_hash=?',[digest(access)]);res.clearCookie('smartcafe_table_access',sessionCookieOptions());}
 for(const k of kind?[kind]:['booking','order','approval'] as const){const name=guestCookie(k);const token=req.cookies?.[name];if(typeof token==='string'&&/^[a-f0-9]{64}$/.test(token))await db.query('DELETE FROM guest_tracking_sessions WHERE token_hash=?',[digest(token)]);if(token!==undefined)res.clearCookie(name,sessionCookieOptions());}
}
export async function saveGuestSession(db:DataSource,req:Request,res:Response,kind:'booking'|'order'|'approval',value:unknown){
 const token=randomBytes(32).toString('hex');await clearGuestSession(db,req,res,kind);
 await db.query('DELETE FROM guest_tracking_sessions WHERE expires_at<=UTC_TIMESTAMP(3) LIMIT 100');
 await db.query('INSERT INTO guest_tracking_sessions(token_hash,scope_kind,encrypted_scope,expires_at) VALUES (?,?,?,DATE_ADD(UTC_TIMESTAMP(3),INTERVAL 8 HOUR))',[digest(token),kind,sealGuestScope(value)]);
 res.cookie(guestCookie(kind),token,{...sessionCookieOptions(),maxAge:8*3600000});
}
export async function loadGuestSession(db:DataSource,req:Pick<Request,'cookies'>,kind:'booking'|'order'|'approval'){
 const token=req.cookies?.[guestCookie(kind)];if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))return null;
 const [row]=await db.query('SELECT encrypted_scope FROM guest_tracking_sessions WHERE token_hash=? AND scope_kind=? AND expires_at>UTC_TIMESTAMP(3)',[digest(token),kind]);
 try{return row?openGuestScope(row.encrypted_scope):null;}catch{return null;}
}
