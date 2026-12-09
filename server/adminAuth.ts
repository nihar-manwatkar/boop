import { createHash, timingSafeEqual } from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';

const ADMIN_PASSCODE = process.env.ADMIN_PASSCODE?.trim() || 'boop-ops';

function tokenForPasscode(passcode: string): string {
  return createHash('sha256').update(`boop-admin:${passcode}`).digest('hex');
}

export const ADMIN_SESSION_TOKEN = tokenForPasscode(ADMIN_PASSCODE);

export function verifyAdminPasscode(passcode: string): boolean {
  const expected = Buffer.from(ADMIN_PASSCODE);
  const actual = Buffer.from(passcode);
  if (expected.length !== actual.length) return false;
  return timingSafeEqual(expected, actual);
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const header = req.header('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token || token !== ADMIN_SESSION_TOKEN) {
    res.status(401).json({ error: 'Admin authentication required' });
    return;
  }
  next();
}
