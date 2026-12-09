import { BadRequestException } from '@nestjs/common';
// Existing MySQL DECIMAL(8,2): retain two decimals, no schema change.
export function paymentTipCents(tip: number, principalCents?: number): number {
  const cents = Math.round(tip * 100);
  if (!Number.isFinite(tip) || tip < 0 || Math.abs(tip * 100 - cents) > 0.000001 || cents > 99_999_900 || (principalCents !== undefined && (cents > principalCents || principalCents + cents > 99_999_999))) {
    throw new BadRequestException('Pourboire invalide : deux décimales maximum, sans dépasser le montant hors pourboire');
  }
  return cents;
}

/** A cash tender is optional for legacy callers. Change is computed on the server. */
export function cashTender(method:string,received:number|undefined,principalCents:number,tipCents:number){
 if(received===undefined)return {cashReceived:null,cashChange:null};
 const cents=Math.round(received*100),due=principalCents+tipCents;
 if(method!=='especes'||!Number.isFinite(received)||Math.abs(received*100-cents)>0.000001||cents<due||cents>99_999_999)throw new BadRequestException('Montant reçu en espèces invalide');
 return {cashReceived:cents/100,cashChange:(cents-due)/100};
}
