export function parseMoney(value: string, emptyAsZero = false): number | null {
  const text = value.trim().replace(",", ".");
  if (!text && emptyAsZero) return 0;
  if (!/^\d+(?:\.\d{0,2})?$/.test(text)) return null;
  const cents = Math.round(Number(text) * 100);
  return Number.isSafeInteger(cents) && cents <= 99_999_999 ? cents : null;
}
export function tipCents(value: string, principalCents: number): number | null {
  const cents = parseMoney(value, true);
  return cents !== null &&
    cents <= 99_999_900 &&
    cents <= principalCents &&
    cents + principalCents <= 99_999_999
    ? cents
    : null;
}
export function cashBreakdown(received: number, tip: number, remaining: number, card: boolean) {
  if (received <= tip || (card && received - tip > remaining) || remaining <= 0) return null;
  const principal = Math.min(received - tip, remaining);
  if (tip > principal) return null;
  return {
    principal,
    tip,
    total: principal + tip,
    change: received - principal - tip,
    remaining: remaining - principal,
  };
}

/** A payment review is invalidated by a concurrent change of amount or state. */
export function samePaymentSnapshot(
  a: { id: number; total: number; paidAmount?: number; paymentStatus: string; status: string },
  b: { id: number; total: number; paidAmount?: number; paymentStatus: string; status: string },
) {
  return (
    a.id === b.id &&
    Math.round(Number(a.total) * 100) === Math.round(Number(b.total) * 100) &&
    Math.round(Number(a.paidAmount ?? 0) * 100) === Math.round(Number(b.paidAmount ?? 0) * 100) &&
    a.paymentStatus === b.paymentStatus &&
    a.status === b.status
  );
}

/** Review a deliberate payment principal. Cash tender never determines the principal. */
export function reviewPayment(
  principalText: string,
  tipText: string,
  cashText: string,
  remaining: number,
  card: boolean,
) {
  const principal = parseMoney(principalText);
  if (principal === null || principal <= 0 || principal > remaining) return null;
  const tip = tipCents(tipText, principal);
  if (tip === null) return null;
  const total = principal + tip;
  const received = card ? total : parseMoney(cashText);
  if (received === null || received < total) return null;
  return {
    principal,
    tip,
    total,
    received,
    change: received - total,
    remaining: remaining - principal,
  };
}
