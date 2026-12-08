import { randomBytes } from 'node:crypto';
/** 50 cryptographic bits, shown as 10 unambiguous characters. Never store plaintext. */
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function createGuestCode(): string {
  return Array.from(randomBytes(10), byte => alphabet[byte & 31]).join('');
}
export function normalizeGuestCode(value: string): string {
  return value.replace(/[\s-]/g, '').trim().toUpperCase();
}
