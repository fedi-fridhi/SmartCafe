import { Injectable, ForbiddenException, ConflictException, BadRequestException, HttpException } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { randomBytes } from 'node:crypto';
import { GuestVerificationService } from '../reservations/guest-verification.service.js';
import { normalizeEmail } from '../shared/security-utils.js';
import { hashSecret, limit } from './order-protection.js';
export type TableClient={id:number;email:string;role:string};
@Injectable()
export class TableEmailAccessService {
 constructor(private readonly db:DataSource,private readonly otp:GuestVerificationService){}
 private async account(manager:Pick<EntityManager,'query'>,email:string,user?:TableClient,lock=false){
  const [row]=await manager.query('SELECT id,role,active FROM users WHERE email=?'+(lock?' FOR UPDATE':''),[email]);
  if(row&&row.role!=='client')throw new ForbiddenException('Cette adresse est réservée au personnel. Utilisez une adresse personnelle.');
  if(user){if(user.role!=='client'||!row||!Number(row.active)||Number(row.id)!==user.id||normalizeEmail(user.email)!==email)throw new ForbiddenException('Utilisez votre compte client.');}
  else if(row)throw new BadRequestException('Cette adresse appartient à un compte client. Connectez-vous à votre compte.');
 }
 async requestPresence(tableId:number,input:string,name:string,secret:string,user?:TableClient){
  const email=normalizeEmail(user?.email??input),hash=hashSecret(secret);
  if(!email||name.trim().length<2||name.trim().length>100)throw new BadRequestException('Indiquez votre nom et votre adresse e-mail.');
  return this.db.transaction(async m=>{
   const [t]=await m.query('SELECT * FROM cafe_tables WHERE id=? FOR UPDATE',[tableId]);
   await this.account(m,email,user,true);
   const [old]=await m.query('SELECT id,status,table_id,email,client_id,(expires_at>UTC_TIMESTAMP(3)) valid FROM table_access_requests WHERE request_hash=? FOR UPDATE',[hash]);
   if(old){if(Number(old.table_id)!==tableId||old.email!==email||Number(old.client_id??0)!==(user?.id??0))throw new ForbiddenException('Demande invalide.');return {id:old.id,status:Number(old.valid)?old.status:'expired',replayed:true};}
   if(!t||Number(t.archived)||!['libre','occupee'].includes(t.status)||t.cleanliness!=='propre')throw new ConflictException('Cette table n’est pas disponible.');
   if(t.status==='occupee'&&!t.occupied_since)throw new ConflictException('Occupation de table invalide.');
   const [quota]=await m.query('SELECT COUNT(*) n FROM table_access_requests WHERE email=? AND created_at>DATE_SUB(UTC_TIMESTAMP(3),INTERVAL 1 HOUR)',[email]);
   const [tableQuota]=await m.query('SELECT COUNT(*) n FROM table_access_requests WHERE table_id=? AND created_at>DATE_SUB(UTC_TIMESTAMP(3),INTERVAL 10 MINUTE)',[tableId]);
   if(Number(quota.n)>=3||Number(tableQuota.n)>=5)throw new HttpException('Trop de demandes. Réessayez plus tard.',429);
   const [pending]=await m.query("SELECT id FROM table_access_requests WHERE table_id=? AND email=? AND status='pending' AND expires_at>UTC_TIMESTAMP(3) LIMIT 1",[tableId,email]);
   if(pending)throw new ConflictException('Une demande est déjà en attente pour cette adresse et cette table.');
   const result=await m.query('INSERT INTO table_access_requests(request_hash,table_id,email,customer_name,client_id,occupation_started_at,expires_at) VALUES (?,?,?,?,?,?,DATE_ADD(UTC_TIMESTAMP(3),INTERVAL 10 MINUTE))',[hash,tableId,email,name.trim(),user?.id??null,t.occupied_since??null]);
   for(const role of ['serveur','gerant'])await m.query('INSERT INTO notifications(event_key,kind,title,message,resource_id,recipient_role) VALUES (?,?,?,?,?,?)',[`table.access.${result.insertId}.${role}`,'table_access_requested','Demande d’accès à une table',`Table ${t.table_number} · Vérifiez la présence du client.`,result.insertId,role]);
   return {id:result.insertId,status:'pending',replayed:false};
  });
 }
 async presenceStatus(secret:string,user?:TableClient){
  const [r]=await this.db.query('SELECT id,status,table_id,client_id,email,(expires_at>UTC_TIMESTAMP(3)) valid FROM table_access_requests WHERE request_hash=?',[hashSecret(secret)]);
  if(!r||Number(r.client_id??0)!==(user?.id??0)||user&&normalizeEmail(user.email)!==r.email)throw new ForbiddenException('Demande introuvable.');
  return {id:r.id,status:Number(r.valid)?r.status:'expired',tableId:r.table_id};
 }
 async pendingPresence(){return this.db.query("SELECT r.id,r.table_id tableId,t.table_number tableNumber,r.customer_name customerName,r.email,r.created_at createdAt FROM table_access_requests r JOIN cafe_tables t ON t.id=r.table_id WHERE r.status='pending' AND r.expires_at>UTC_TIMESTAMP(3) ORDER BY r.created_at LIMIT 100");}
 async decidePresence(id:number,accept:boolean,staffId:number){
  return this.db.transaction(async m=>{
   const [hint]=await m.query('SELECT table_id FROM table_access_requests WHERE id=?',[id]);
   if(!hint)throw new BadRequestException('Demande introuvable.');
   const [t]=await m.query('SELECT * FROM cafe_tables WHERE id=? FOR UPDATE',[hint.table_id]);
   const [r]=await m.query('SELECT *, (expires_at>UTC_TIMESTAMP(3)) valid FROM table_access_requests WHERE id=? FOR UPDATE',[id]);
   if(!r||!Number(r.valid))throw new ConflictException('Demande expirée.');
   if(r.status!=='pending')return {status:r.status,replayed:true};
   if(accept){
    if(!t||Number(t.archived)||t.cleanliness!=='propre'||!['libre','occupee'].includes(t.status)||String(t.occupied_since??'')!==String(r.occupation_started_at??''))throw new ConflictException('La table a changé depuis la demande. Refusez cette demande.');
    const [u]=await m.query('SELECT id,role,active FROM users WHERE email=? FOR UPDATE',[r.email]);
    if(r.client_id?(!u||u.role!=='client'||!Number(u.active)||Number(u.id)!==Number(r.client_id)):!!u)throw new ConflictException('Le statut du compte a changé. Refusez cette demande.');
    if(t.status==='libre'){
     const now=new Date();const horizon=new Date(now.getTime()+30*60_000);
     const [reserved]=await m.query("SELECT id FROM reservations WHERE table_id=? AND status='confirmee' AND starts_at<? AND DATE_ADD(starts_at,INTERVAL duration_minutes MINUTE)>? LIMIT 1 FOR UPDATE",[r.table_id,horizon,now]);
     if(reserved)throw new ConflictException('Cette table est réservée. Choisissez une autre table.');
     await m.query("UPDATE cafe_tables SET status='occupee',occupied_since=UTC_TIMESTAMP(3),updated_at=CURRENT_TIMESTAMP WHERE id=?",[r.table_id]);
     const [clock]=await m.query('SELECT occupied_since FROM cafe_tables WHERE id=?',[r.table_id]);t.occupied_since=clock.occupied_since;
    }
    await this.grant(m,r.table_id,r.email,t.occupied_since,r.client_id,staffId);
   }
   const status=accept?'approved':'refused';
   await m.query('UPDATE table_access_requests SET status=?,decided_by=?,decided_at=UTC_TIMESTAMP(3) WHERE id=?',[status,staffId,id]);
   return {status,replayed:false};
  });
 }
 private async grant(m:EntityManager,tableId:number,email:string,occupation:Date,clientId:number|null,staffId:number){
   const hours=limit('TABLE_ORDER_ACCESS_HOURS',12,24);
   await m.query(`INSERT INTO table_email_access(table_id,email,occupation_started_at,client_id,expires_at,issued_by) VALUES (?,?,?,?,DATE_ADD(UTC_TIMESTAMP(3),INTERVAL ? HOUR),?) ON DUPLICATE KEY UPDATE occupation_started_at=VALUES(occupation_started_at),client_id=VALUES(client_id),token_hash=NULL,expires_at=VALUES(expires_at),issued_by=VALUES(issued_by)`,[tableId,email,occupation,clientId,hours,staffId]);
   return {tableId,validHours:hours};
 }
 private async invited(manager:Pick<EntityManager,'query'>,tableId:number,email:string,user?:TableClient,lock=false){
  await this.account(manager,email,user,lock);
  const [row]=await manager.query(`SELECT a.email FROM table_email_access a JOIN cafe_tables t ON t.id=a.table_id AND t.occupied_since=a.occupation_started_at WHERE a.table_id=? AND a.email=? AND a.client_id <=> ? AND a.expires_at>UTC_TIMESTAMP(3) AND t.status='occupee' AND t.cleanliness='propre' AND t.archived=0${lock?' FOR UPDATE':''}`,[tableId,email,user?.id??null]);
  if(!row)throw new ForbiddenException('Demandez au serveur d’autoriser votre présence à cette table.');
 }
 async request(tableId:number,input:string){const email=normalizeEmail(input);await this.invited(this.db,tableId,email);return this.otp.request(email);}
 async verify(tableId:number,input:string,code:string){const email=normalizeEmail(input);await this.invited(this.db,tableId,email);const {proof}=await this.otp.verify(email,code);return this.activate(tableId,email,undefined,proof);}
 async activateClient(tableId:number,user:TableClient){return this.activate(tableId,normalizeEmail(user.email),user);}
 private async activate(tableId:number,email:string,user?:TableClient,proof?:string){
  return this.db.transaction(async m=>{
   await m.query('SELECT id FROM cafe_tables WHERE id=? FOR UPDATE',[tableId]);
   await this.invited(m,tableId,email,user,true);
   if(!user)await this.otp.consume(m,email,proof);
   const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';const token=Array.from(randomBytes(16),b=>alphabet[b&31]).join('');
   await m.query('UPDATE table_email_access SET token_hash=? WHERE table_id=? AND email=?',[hashSecret(token),tableId,email]);
   return {tableId,token};
  });
 }
 async current(token:unknown,user?:TableClient){
  if(typeof token!=='string'||!/^[A-HJ-NP-Z2-9]{16}$/.test(token)||user&&user.role!=='client')return {tableId:null};
  const [row]=await this.db.query(`SELECT a.table_id FROM table_email_access a JOIN cafe_tables t ON t.id=a.table_id AND t.occupied_since=a.occupation_started_at LEFT JOIN users u ON u.email=a.email WHERE a.token_hash=? AND a.client_id <=> ? AND a.expires_at>UTC_TIMESTAMP(3) AND t.status='occupee' AND t.cleanliness='propre' AND t.archived=0 AND ( (a.client_id IS NULL AND u.id IS NULL) OR (u.id=a.client_id AND u.active=1 AND u.role='client'))`,[hashSecret(token),user?.id??null]);
  return {tableId:row?.table_id??null};
 }
}
