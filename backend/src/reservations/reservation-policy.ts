export type BookingPolicy = {open:string;close:string;maxDays:number;maxDuration:number};
const timePattern=/^(?:[01]\d|2[0-3]):[0-5]\d$/;
function minutes(value:string) { const [h,m]=value.split(':').map(Number); return h*60+m; }
export function policyFromEnv(env:NodeJS.ProcessEnv):BookingPolicy {
  const open=env.CAFE_OPEN_TIME ?? '08:00', close=env.CAFE_CLOSE_TIME ?? '20:00';
  const maxDays=Number(env.RESERVATION_MAX_DAYS ?? 30), maxDuration=Number(env.RESERVATION_MAX_DURATION_MINUTES ?? 480);
  if (!timePattern.test(open) || !timePattern.test(close) || minutes(open)>=minutes(close) || !Number.isInteger(maxDays) || maxDays<1 || maxDays>365 || !Number.isInteger(maxDuration) || maxDuration<1 || maxDuration>480) throw new Error('Configuration des horaires de réservation invalide');
  return {open,close,maxDays,maxDuration};
}
function tunisParts(date:Date) {
  const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Tunis',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).formatToParts(date);
  const p=Object.fromEntries(parts.map(x=>[x.type,x.value]));
  return {day:`${p.year}-${p.month}-${p.day}`,minute:Number(p.hour)*60+Number(p.minute)+Number(p.second)/60};
}
export function bookingError(start:Date,duration:number,now:Date,policy:BookingPolicy):string|null {
  if (!Number.isFinite(start.getTime()) || start.getTime()<=now.getTime()) return 'La date de réservation doit être future et valide';
  if (start.getTime()>now.getTime()+policy.maxDays*86_400_000) return `Réservation limitée à ${policy.maxDays} jours à l’avance`;
  if (!Number.isInteger(duration) || duration<1 || duration>policy.maxDuration) return 'Durée de réservation invalide';
  const a=tunisParts(start), b=tunisParts(new Date(start.getTime()+duration*60_000));
  if (a.day!==b.day || a.minute<minutes(policy.open) || b.minute>minutes(policy.close)) return `Créneau hors horaires du café (${policy.open}–${policy.close}, heure de Tunis)`;
  return null;
}
export function normalizePhone(value:string):string { return value.trim().replace(/[ .()-]/g,''); }
export function validPhone(value:string):boolean { return /^(?:\+[1-9]\d{7,14}|[2-9]\d{7})$/.test(normalizePhone(value)); }
