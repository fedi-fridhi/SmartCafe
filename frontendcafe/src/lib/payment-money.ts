export function parseMoney(value: string, emptyAsZero = false): number | null {
  const text = value.trim().replace(',', '.');
  if (!text && emptyAsZero) return 0;
  if (!/^\d+(?:\.\d{0,2})?$/.test(text)) return null;
  const cents = Math.round(Number(text) * 100);
  return Number.isSafeInteger(cents) && cents <= 99_999_999 ? cents : null;
}
export function tipCents(value: string, principalCents: number): number | null {
  const cents = parseMoney(value, true);
  return cents !== null && cents <= 99_999_900 && cents <= principalCents && cents + principalCents <= 99_999_999 ? cents : null;
}
export function cashBreakdown(received: number, tip: number, remaining: number, card: boolean) {
  if (received <= tip || (card && received - tip > remaining) || remaining <= 0) return null;
  const principal = Math.min(received - tip, remaining);
  if (tip > principal) return null;
  return {principal, tip, total: principal + tip, change: received-principal-tip, remaining:remaining-principal};
}
