import { BadRequestException, HttpException, HttpStatus } from '@nestjs/common';
import { createHash, createHmac } from 'node:crypto';
import {isDrinkOption} from './order-options.js';
import type { CreateOrderDto } from './dto/create-order.dto.js';

export const hashSecret = (s:string) => createHash('sha256').update(s).digest('hex');
export function limit(name:string, fallback:number, max:number) {
  const n=Number(process.env[name] ?? fallback);
  return Number.isSafeInteger(n)&&n>0&&n<=max?n:fallback;
}
export function orderLimits() {return {
  item:limit('ORDER_MAX_ITEM_QUANTITY',5,20), total:limit('ORDER_MAX_TOTAL_QUANTITY',10,40),
  distinct:limit('ORDER_MAX_DISTINCT_PRODUCTS',10,15), amount:limit('ORDER_MAX_TOTAL_TND',80,200),
  pending:limit('ORDER_MAX_PENDING_PER_TABLE_SESSION',2,50), minute:limit('ORDER_RATE_LIMIT_PER_MINUTE',2,100),
  tenMinutes:limit('ORDER_RATE_LIMIT_PER_10_MINUTES',5,1000),
};}
export function validateOrderLines(dto:CreateOrderDto, exceptional=false) {
  if(!Array.isArray(dto.items)||!dto.items.length||dto.items.length>50) throw new BadRequestException('Nombre de lignes de commande invalide');
  const quantities=new Map<string,number>();let total=0;
  for(const item of dto.items){
    if(typeof item.productId!=='string'||!item.productId.trim()||item.productId.length>100||!Number.isSafeInteger(item.quantity)||item.quantity<1||item.quantity>99||!isDrinkOption(item.option??'standard')) throw new BadRequestException('Article ou quantité invalide');
    quantities.set(item.productId,(quantities.get(item.productId)??0)+item.quantity);total+=item.quantity;
  }
  const caps=orderLimits();
  if(total>(exceptional?40:caps.total)||quantities.size>(exceptional?15:caps.distinct)||[...quantities.values()].some(q=>q>(exceptional?20:caps.item)))throw new BadRequestException('Quantité maximale de commande dépassée. Contactez le personnel pour une commande importante.');
  return quantities;
}
export function orderFingerprint(dto:CreateOrderDto) {return hashSecret(JSON.stringify({tableId:dto.tableId,guestName:dto.guestName?.trim()??null,items:dto.items.map(i=>[i.productId,i.quantity,i.option??'standard']),reason:dto.largeOrderReason?.trim()??null}));}
export function replayGuestCode(key:string, scope:string) {
  const secret=process.env.JWT_SECRET;
  if(!secret)throw new Error('JWT_SECRET absent');
  const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from(createHmac('sha256',secret).update(`order-replay-v1:${scope}:${key}`).digest().subarray(0,10),b=>alphabet[b&31]).join('');
}
export function rejectRate() {throw new HttpException('Vous avez envoyé plusieurs commandes récemment. Veuillez patienter avant de réessayer.',HttpStatus.TOO_MANY_REQUESTS);}

export function approvalLimits() {const hard=limit('ORDER_PUBLIC_HARD_LIMIT_TND',200,200);return {threshold:Math.min(orderLimits().amount,hard),hard,staffHard:limit('ORDER_STAFF_HARD_LIMIT_TND',500,500),expiry:limit('ORDER_APPROVAL_EXPIRY_MINUTES',10,30)};}
export function approvalReason(quantities:Map<string,number>,balanceCents:number,orderCents:number,staffException=false) {
 const caps=orderLimits(), policy=approvalLimits();
 const sum=balanceCents+orderCents;
 if(!Number.isSafeInteger(sum)||balanceCents<0||orderCents<=0||sum>(staffException?policy.staffHard:policy.hard)*100)throw new BadRequestException('Pour une commande de ce montant, veuillez contacter notre personnel.');
 const reasons:string[]=[];
 if(sum>policy.threshold*100)reasons.push('Plafond de la table dépassé');
 if([...quantities.values()].some(q=>q>caps.item)||[...quantities.values()].reduce((a,b)=>a+b,0)>caps.total||quantities.size>caps.distinct)reasons.push('Quantité exceptionnelle');
 return reasons.join(' ; ');
}
