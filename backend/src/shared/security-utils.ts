import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';

export function normalizeEmail(email: string): string { return email.trim().toLowerCase(); }

export function requiresEmailVerification(env: NodeJS.ProcessEnv): boolean {
  return env.NODE_ENV === 'production' || env.EMAIL_VERIFICATION_REQUIRED !== 'false';
}
export function isDuplicateKey(error: unknown): boolean {
  const e = error as { code?: string; driverError?: { code?: string } } | null;
  return e?.code === 'ER_DUP_ENTRY' || e?.driverError?.code === 'ER_DUP_ENTRY';
}
export function newVerificationCode(): string { return String(randomInt(0, 1_000_000)).padStart(6, '0'); }
export function verificationHash(secret: string, userId: number, email: string, code: string): string {
  if (!secret) throw new Error('JWT_SECRET manquant');
  return createHmac('sha256', secret).update(JSON.stringify(['email-verification-v1', userId, normalizeEmail(email), code])).digest('hex');
}
export function equalHash(a: string, b: string): boolean {
  return /^[a-f0-9]{64}$/.test(a) && /^[a-f0-9]{64}$/.test(b) && timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
}
