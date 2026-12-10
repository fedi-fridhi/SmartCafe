import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import type { DataSource } from 'typeorm';
export type ArchiveRole='serveur'|'barista';
const eligible=(role:ArchiveRole)=>role==='barista'?"o.status IN ('servie','payee','annulee')":"o.status IN ('servie','payee','annulee') AND (o.payment_status IN ('paye','rembourse') OR (o.status='annulee' AND NOT EXISTS(SELECT 1 FROM payment_records p WHERE p.order_id=o.id AND p.kind='payment'))) AND NOT EXISTS(SELECT 1 FROM tpe_payment_requests t WHERE t.order_id=o.id AND t.status='PENDING')";
export async function staffHistory(db:DataSource,userId:number,role:ArchiveRole){
 return db.query(`SELECT o.id,o.reference,o.status,o.created_at createdAt,t.table_number tableNumber,a.archived_at archivedAt FROM orders o JOIN cafe_tables t ON t.id=o.table_id LEFT JOIN order_staff_archive a ON a.order_id=o.id AND a.user_id=? AND a.role=? WHERE ${eligible(role)} ORDER BY o.created_at DESC,o.id DESC LIMIT 500`,[userId,role]);
}
export async function archiveOrders(db:DataSource,userId:number,role:ArchiveRole,id?:number,restore=false){
 if(restore){if(!id)throw new BadRequestException('Commande requise');const result=await db.query('DELETE FROM order_staff_archive WHERE order_id=? AND user_id=? AND role=?',[id,userId,role]);return {updated:Number(result.affectedRows??0)};}
 return db.transaction('READ COMMITTED',async m=>{
  // Lock only requested/eligible orders, re-evaluate eligibility in the INSERT.
  if(id){const [order]=await m.query('SELECT id FROM orders WHERE id=? FOR UPDATE',[id]);if(!order)throw new NotFoundException('Commande introuvable');const [allowed]=await m.query(`SELECT o.id FROM orders o WHERE o.id=? AND ${eligible(role)}`,[id]);if(!allowed)throw new ConflictException('Commande encore active ou non réglée.');}
  const result=await m.query(`INSERT INTO order_staff_archive(order_id,user_id,role) SELECT o.id,?,? FROM orders o WHERE ${eligible(role)} ${id?'AND o.id=?':''} ON DUPLICATE KEY UPDATE archived_at=order_staff_archive.archived_at`,[userId,role,...(id?[id]:[])]);return {updated:Number(result.affectedRows??0)};
 });
}
const date=(s:string)=>{const d=new Date(`${s}T00:00:00Z`);if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==s)throw new BadRequestException('Date invalide');return d;};
export async function staffPayments(db:DataSource,actor:number,role:'serveur'|'gerant',from:string,to:string,employee?:number,method?:string){
 const start=date(from),end=date(to);if(end<start||end.getTime()-start.getTime()>366*86400000)throw new BadRequestException('Période invalide (366 jours maximum)');end.setUTCDate(end.getUTCDate()+1);
 const selected=role==='serveur'?actor:employee;
 if(method&&!['especes','carte_sur_place','carte_sandbox'].includes(method))throw new BadRequestException('Moyen de paiement invalide');
 const params=[`${from} 00:00:00`,`${end.toISOString().slice(0,10)} 00:00:00`,...(selected?[selected]:[]),...(method?[method]:[])];
 const where=`p.created_at>=? AND p.created_at<? ${selected?'AND p.recorded_by=?':''} ${method?'AND p.method=?':''}`;
 const rows=await db.query(`SELECT p.recorded_by employeeId,COALESCE(MAX(p.recorded_by_name),MAX(u.name),'Encaissement non attribué') employeeName,COUNT(CASE WHEN p.kind='payment' THEN 1 END) payments,COUNT(DISTINCT CASE WHEN p.kind='payment' THEN p.order_id END) orders,COALESCE(SUM(CASE WHEN p.kind='payment' AND p.method='especes' THEN p.amount ELSE 0 END),0) cash,COALESCE(SUM(CASE WHEN p.kind='payment' AND p.method='carte_sur_place' THEN p.amount ELSE 0 END),0) card,COALESCE(SUM(CASE WHEN p.kind='payment' AND p.method='carte_sandbox' THEN p.amount ELSE 0 END),0) legacyCard,COALESCE(SUM(CASE WHEN p.kind='payment' THEN p.amount ELSE 0 END),0) principal,COALESCE(SUM(CASE WHEN p.kind='payment' THEN p.tip ELSE 0 END),0) tips,COALESCE(SUM(CASE WHEN p.kind='refund' THEN p.amount ELSE 0 END),0) refunds,COALESCE(SUM(CASE WHEN p.kind='refund' THEN p.tip ELSE 0 END),0) refundedTips,MAX(CASE WHEN p.kind='payment' THEN p.created_at END) lastPayment FROM payment_records p LEFT JOIN users u ON u.id=p.recorded_by WHERE ${where} GROUP BY p.recorded_by ORDER BY principal DESC`,params);
 const payments=await db.query(`SELECT p.id,p.recorded_by employeeId,COALESCE(p.recorded_by_name,u.name,'Encaissement non attribué') employeeName,p.kind,p.method,p.amount,p.tip,p.cash_received cashReceived,p.cash_change cashChange,p.created_at createdAt,p.tpe_reference tpeReference,o.reference,t.table_number tableNumber,COALESCE(c.name,o.guest_name,'Client anonyme') customerName FROM payment_records p JOIN orders o ON o.id=p.order_id JOIN cafe_tables t ON t.id=o.table_id LEFT JOIN users u ON u.id=p.recorded_by LEFT JOIN users c ON c.id=o.client_id WHERE ${where} ORDER BY p.created_at DESC,p.id DESC LIMIT 500`,params);
 const [overall]=await db.query(`SELECT COUNT(DISTINCT CASE WHEN p.kind='payment' THEN p.order_id END) orders FROM payment_records p WHERE ${where}`,params);
 return {from,to,rows,payments,overallOrders:Number(overall.orders),historyLimit:500};
}
