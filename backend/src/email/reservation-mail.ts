import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto';
import type { ReservationEntity } from '../reservations/reservation.entity.js';
export type ReservationMailEvent = 'en_attente' | 'confirmee' | 'refusee' | 'annulee';
export const subjects: Record<ReservationMailEvent,string> = {
  en_attente: 'SmartCafé — Votre demande de réservation a été enregistrée',
  confirmee: 'SmartCafé — Votre réservation est confirmée',
  refusee: 'SmartCafé — Votre réservation est refusée',
  annulee: 'SmartCafé — Votre réservation est annulée',
};
const key = () => { const secret=process.env.MAIL_OUTBOX_SECRET || process.env.JWT_SECRET; if(!secret) throw new Error('Clé de chiffrement indisponible'); return createHmac('sha256',secret).update('smartcafe:reservation-mail:v1').digest(); };
export function sealMail(text:string) { const iv=randomBytes(12); const c=createCipheriv('aes-256-gcm',key(),iv); return Buffer.concat([iv,c.update(text,'utf8'),c.final(),c.getAuthTag()]).toString('base64'); }
export function openMail(encoded:string) { const b=Buffer.from(encoded,'base64'); const d=createDecipheriv('aes-256-gcm',key(),b.subarray(0,12)); d.setAuthTag(b.subarray(-16)); return Buffer.concat([d.update(b.subarray(12,-16)),d.final()]).toString('utf8'); }
const escapeHtml=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
export function reservationMail(r:ReservationEntity,event:ReservationMailEvent,tableNumber:number|null,code?:string) {
 const lines=[`Bonjour ${r.visitorName},`,subjects[event].replace('SmartCafé — ',''),`Référence de réservation : ${r.reference}`, ...(code && event==='en_attente'?[`Code privé : ${code}`, 'Gardez ce code confidentiel pour consulter ou annuler votre réservation.']:[]),`Date et heure : ${r.startsAt.toLocaleString('fr-TN',{dateStyle:'full',timeStyle:'short',timeZone:'Africa/Tunis'})}`,`Table : ${tableNumber??'—'}`,`Nombre de personnes : ${r.partySize}`, ...(event==='confirmee'?['Une nouvelle consommation est nécessaire toutes les quatre heures d’occupation après la dernière consommation servie.']:[])];
 const origin=process.env.PUBLIC_APP_URL; if(origin){try{const u=new URL(r.clientId===null?'/reservation':'/client',origin);if(['https:','http:'].includes(u.protocol))lines.push(`Suivi : ${u.href}`);}catch{/* configuration optionnelle */}}
 return {subject:subjects[event],text:lines.join('\n\n'),html:`<div style="font-family:Arial;color:#39271e;background:#f8f3ec;padding:24px"><h2>SmartCafé</h2>${lines.map(x=>`<p>${escapeHtml(x)}</p>`).join('')}</div>`};
}
