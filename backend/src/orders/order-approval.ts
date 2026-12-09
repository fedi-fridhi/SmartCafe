import type { EntityManager } from 'typeorm';
import { NotificationEntity } from '../notifications/notification.entity.js';
export type ApprovalStatus='pending'|'approved'|'refused'|'expired';
export interface ApprovalRow {
 code_hash?:string|null;code_expired?:number;code_attempts?:number;code_issues?:number;code_expires_at?:Date|null;
 id:number;request_key:string;scope_hash:string;request_hash:string;table_id:number;occupation_started_at:Date;access_hash:string|null;
 client_id:number|null;staff_id:number|null;customer_name:string;guest_name:string|null;items_json:unknown;preview_json:unknown;
 amount:number|string;balance:number|string;reason:string;status:ApprovalStatus;expires_at:Date;decided_at:Date|null;decided_by:number|null;
 decision_reason:string|null;order_id:number|null;created_at:Date;table_number?:number;is_expired?:number;expires_epoch?:number|string;created_epoch?:number|string;decided_epoch?:number|string|null;
}
export function jsonValue<T>(value:unknown):T{return (typeof value==='string'?JSON.parse(value):value) as T;}
export const approvalDates=(alias:string)=>`TIMESTAMPDIFF(MICROSECOND,'1970-01-01',${alias}.expires_at)/1000 AS expires_epoch,TIMESTAMPDIFF(MICROSECOND,'1970-01-01',${alias}.created_at)/1000 AS created_epoch,TIMESTAMPDIFF(MICROSECOND,'1970-01-01',${alias}.decided_at)/1000 AS decided_epoch,(${alias}.expires_at<=UTC_TIMESTAMP(3)) AS is_expired,(${alias}.code_expires_at<=UTC_TIMESTAMP(3)) AS code_expired`;
function utcDate(value:unknown,fallback:Date|null){return value==null?fallback:new Date(Number(value));}
export function approvalView(row:ApprovalRow){return {id:row.id,tableId:row.table_id,tableNumber:row.table_number??row.table_id,customerName:row.customer_name,items:jsonValue<Array<{productName:string;quantity:number;unitPrice:number;lineTotal:number}>>(row.preview_json),amount:Number(row.amount),balance:Number(row.balance),reason:row.reason,status:row.status==='approved'&&!row.order_id?'authorized' as const:row.status,codeReady:!!row.code_hash&&Number(row.code_expired)===0&&Number(row.code_attempts)<3,expiresAt:utcDate(row.expires_epoch,row.expires_at),createdAt:utcDate(row.created_epoch,row.created_at),decidedAt:utcDate(row.decided_epoch,row.decided_at),decisionReason:row.decision_reason,orderId:row.order_id};}
export async function outstandingCents(m:EntityManager,tableId:number,occupation:Date|null){
 if(!occupation)return 0;
 // Amount excludes tip. Fully refunded orders are settled, not new debt. Legacy paid rows have no receipt.
 const [row]=await m.query(`SELECT COALESCE(SUM(GREATEST(0,o.total-COALESCE((SELECT SUM(p.amount) FROM payment_records p WHERE p.order_id=o.id AND p.kind='payment'),0))),0) AS balance FROM orders o WHERE o.table_id=? AND (o.occupancy_started_at=? OR o.occupancy_started_at IS NULL) AND o.status NOT IN ('annulee','payee') AND o.payment_status NOT IN ('paye','rembourse')`,[tableId,occupation]);
 return Math.round(Number(row.balance)*100);
}
export async function approvalDecisionNotification(m:EntityManager,row:ApprovalRow,status:ApprovalStatus){
 await m.query('UPDATE notifications SET read_at=COALESCE(read_at,UTC_TIMESTAMP()) WHERE event_key IN (?,?,?)',[`approval.request.${row.id}`,`approval.server.${row.id}`,`approval.authorized.${row.id}`]);
 if(row.client_id||row.staff_id)await m.insert(NotificationEntity,{eventKey:`approval.${status}.${row.id}`,kind:`approval_${status}`,title:status==='approved'?'Commande autorisée':status==='refused'?'Commande refusée':'Demande expirée',message:`Votre demande pour la table ${row.table_number??row.table_id} : ${status==='approved'?'autorisée':status==='refused'?'refusée':'expirée'}.`,resourceId:row.id,recipientUserId:row.client_id??row.staff_id,recipientRole:null,readAt:null});
}
