import type { OrderEntity } from '../orders/order.entity.js';
import type { OrderItemEntity } from '../orders/order-item.entity.js';
const escape=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const money=(x:number)=>Number(x).toFixed(2)+' DT';
export function orderMail(order:OrderEntity,table:number,items:OrderItemEntity[],code?:string,customerName?:string){
 const subject='SmartCafé — Confirmation et suivi de votre commande';
 const lines=[order.guestName||customerName?`Bonjour ${order.guestName??customerName},`:'Bonjour,','Votre commande est enregistrée et attend sa préparation.',`Référence : ${order.reference}`,`Table : ${table}`,`Date : ${new Date(order.createdAt).toLocaleString('fr-TN',{timeZone:'Africa/Tunis'})}`,...items.map(i=>`${i.productName} × ${i.quantity} : ${money(i.lineTotal)}`),`Total : ${money(order.total)}`,...(code?[`Nom pour le suivi : ${order.guestName}`,`Code privé de suivi : ${code}`,'Conservez ces informations confidentielles.']:['Connectez-vous à votre compte pour consulter votre commande.'])];
 let url:string|undefined;try{const target=new URL(code?'/suivi':'/client',process.env.PUBLIC_APP_URL);if((target.protocol==='https:'&&!(process.env.NODE_ENV==='production'&&['localhost','127.0.0.1','[::1]'].includes(target.hostname)))||(process.env.NODE_ENV!=='production'&&target.protocol==='http:'))url=target.href;}catch{/* no link if no configured origin */}
 return {subject,text:[...lines,...(url?[`Suivre ma commande : ${url}`]:[])].join('\n'),html:`<div style="font-family:Arial;color:#39271e;padding:24px"><h2>SmartCafé</h2>${lines.map(x=>`<p>${escape(x)}</p>`).join('')}${url?`<p><a href="${escape(url)}">Suivre ma commande</a></p>`:''}</div>`};
}
