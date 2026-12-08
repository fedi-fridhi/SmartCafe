import { HttpException, HttpStatus } from '@nestjs/common';
// Local single-instance limit. Use shared store before horizontal scaling.
const attempts = new Map<string, { count: number; until: number }>();
export function checkGuestAttempts(scope: string, key: string, max = 20, windowMs = 600_000): void {
  const now = Date.now();
  const id = `${scope}:${key}`;
  const saved = attempts.get(id);
  if (!saved || saved.until <= now) {
    if (attempts.size >= 20000) {
      for (const [k, v] of attempts) if (v.until <= now) attempts.delete(k);
      if (attempts.size >= 20000 && !attempts.has(id)) throw new HttpException('Trop de demandes. Réessayez plus tard.', HttpStatus.TOO_MANY_REQUESTS);
    }
    attempts.set(id, { count: 1, until: now + windowMs });
    return;
  }
  if (saved.count >= max) throw new HttpException('Trop de demandes. Réessayez plus tard.', HttpStatus.TOO_MANY_REQUESTS);
  saved.count += 1;
}
