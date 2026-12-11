import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

export function uid(prefix: string): string {
  return `${prefix}_${randomBytes(12).toString('hex')}`;
}

export function hashToken(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

export function hashOtp(phone: string, code: string): string {
  return createHash('sha256').update(`${phone}:${code}`).digest('hex');
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, 32).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(':');
  if (!salt || !hash) return false;
  const next = scryptSync(password, salt, 32);
  const prev = Buffer.from(hash, 'hex');
  if (prev.length !== next.length) return false;
  return timingSafeEqual(prev, next);
}

export function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export function randomToken(): string {
  return randomBytes(32).toString('hex');
}

export function randomOtp(): string {
  return String(100000 + (randomBytes(4).readUInt32BE(0) % 900000));
}
