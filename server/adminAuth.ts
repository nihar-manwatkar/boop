import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { sql } from './db.js';
import { newId } from './ids.js';

const SESSION_DAYS = 14;
const isHosted =
  process.env.VERCEL === '1' ||
  process.env.NODE_ENV === 'production' ||
  Boolean(process.env.DATABASE_URL?.trim());

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(':');
  if (!salt || !hash) return false;
  const next = scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, 'hex');
  if (expected.length !== next.length) return false;
  return timingSafeEqual(expected, next);
}

function newSessionToken(): string {
  return createHash('sha256').update(randomBytes(48)).digest('hex');
}

function normalizeUsername(value: string): string {
  return value.trim().toLowerCase();
}

export async function ensureAdminBootstrap(): Promise<void> {
  const existing = await sql<{ count: string }>('select count(*)::text as count from admin_users');
  if (Number(existing[0]?.count ?? 0) > 0) return;

  const username = normalizeUsername(
    process.env.ADMIN_USERNAME?.trim() ||
      process.env.ADMIN_EMAIL?.trim().split('@')[0] ||
      (!isHosted ? 'admin' : ''),
  );
  const password = process.env.ADMIN_PASSWORD?.trim() || (!isHosted ? 'boop-ops-local' : '');
  const name = process.env.ADMIN_NAME?.trim() || 'BOOP Ops';
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase() || `${username}@boop.local`;

  if (!username || !password) {
    console.warn(
      'admin: no ADMIN_USERNAME/ADMIN_PASSWORD set and no admin users exist — dashboard login will stay locked until credentials are configured',
    );
    return;
  }

  await sql(
    `insert into admin_users (id, email, username, name, password_hash) values ($1,$2,$3,$4,$5)`,
    [newId('admin'), email, username, name, hashPassword(password)],
  );
  console.log(`admin: bootstrapped ops user ${username}`);
}

export async function loginAdmin(
  usernameInput: string,
  password: string,
): Promise<{ token: string; username: string; name: string } | null> {
  const username = normalizeUsername(usernameInput);
  if (!username || !password) return null;

  const rows = await sql<{ id: string; username: string; name: string; password_hash: string }>(
    `select id, username, name, password_hash from admin_users where username = $1`,
    [username],
  );
  const admin = rows[0];
  if (!admin || !verifyPassword(password, admin.password_hash)) return null;

  const token = newSessionToken();
  await sql(
    `insert into admin_sessions (token, admin_user_id, expires_at)
     values ($1,$2, now() + ($3 || ' days')::interval)`,
    [token, admin.id, String(SESSION_DAYS)],
  );

  return { token, username: admin.username, name: admin.name };
}

export async function logoutAdmin(token: string): Promise<void> {
  if (!token) return;
  await sql(`delete from admin_sessions where token = $1`, [token]);
}

export async function requireAdmin(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const header = req.header('authorization') || '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    if (!token) {
      res.status(401).json({ error: 'Admin authentication required' });
      return;
    }

    const rows = await sql<{ token: string }>(
      `select token from admin_sessions
       where token = $1 and expires_at > now()`,
      [token],
    );
    if (!rows[0]) {
      res.status(401).json({ error: 'Admin authentication required' });
      return;
    }

    next();
  } catch (error) {
    console.error('admin auth failed', error);
    res.status(500).json({ error: 'Could not verify admin session' });
  }
}
