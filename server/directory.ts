import { createHash, randomBytes } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';

export interface DirectoryAccount {
  id: string;
  phone: string;
  email: string | null;
  role: 'user' | 'admin';
  status: 'active' | 'suspended' | 'banned';
  neighborhood: string | null;
  city: string;
  onboardingStep: 'pet' | 'parent' | 'prefs' | 'done';
  createdAt: string;
  updatedAt: string;
  petName?: string;
  parentName?: string;
  deleted?: boolean;
  /** Full demo profile blob so any device can restore the account after OTP. */
  profile?: Record<string, unknown>;
}

export interface DirectoryAdmin {
  id: string;
  phone: string;
  name: string | null;
  passwordHash: string | null;
  createdAt: string;
  isPrimary?: boolean;
}

export interface DirectoryDeletion {
  id: string;
  userId: string;
  phone: string | null;
  email: string | null;
  parentName?: string | null;
  petName?: string | null;
  reason: string;
  details?: string | null;
  deletedAt: string;
}

interface DirectoryState {
  sessions: { token: string; expiresAt: number }[];
  accounts: Record<string, DirectoryAccount>;
  admins: Record<string, DirectoryAdmin>;
  deleted: DirectoryDeletion[];
}

const PRIMARY_ADMIN_PHONE = '+919999999999';
const MAX_ACCOUNTS = 2000;
const MAX_DELETED = 2000;
const MAX_ADMINS = 50;

let queue: Promise<unknown> = Promise.resolve();

function storePath() {
  if (process.env.VERCEL) return path.join('/tmp', 'boop-directory.json');
  return path.join(process.cwd(), '.data', 'boop-directory.json');
}

function emptyState(): DirectoryState {
  return {
    sessions: [],
    accounts: {},
    admins: {
      [PRIMARY_ADMIN_PHONE]: {
        id: 'admin_primary',
        phone: PRIMARY_ADMIN_PHONE,
        name: 'Primary Admin',
        passwordHash: null,
        createdAt: '2024-01-01T00:00:00.000Z',
        isPrimary: true,
      },
    },
    deleted: [],
  };
}

const DIRECTORY_NAMESPACE = 'boop-admin-directory-ce87';
const DIRECTORY_KEY = '51bb2a5af8469f7f31022346f8601caa9e1d41b8449855d0c30458cafa0c7c8b';

function ensurePrimaryAdmin(state: DirectoryState) {
  if (!state.admins || typeof state.admins !== 'object') state.admins = {};
  if (!state.admins[PRIMARY_ADMIN_PHONE]) {
    state.admins[PRIMARY_ADMIN_PHONE] = {
      id: 'admin_primary',
      phone: PRIMARY_ADMIN_PHONE,
      name: 'Primary Admin',
      passwordHash: null,
      createdAt: '2024-01-01T00:00:00.000Z',
      isPrimary: true,
    };
  } else {
    state.admins[PRIMARY_ADMIN_PHONE].isPrimary = true;
    state.admins[PRIMARY_ADMIN_PHONE].id = 'admin_primary';
  }
}

function normalizeState(parsed: Partial<DirectoryState> | null | undefined): DirectoryState {
  const state: DirectoryState = {
    sessions: Array.isArray(parsed?.sessions) ? parsed.sessions : [],
    accounts: parsed?.accounts && typeof parsed.accounts === 'object' ? parsed.accounts : {},
    admins: parsed?.admins && typeof parsed.admins === 'object' ? parsed.admins : {},
    deleted: Array.isArray(parsed?.deleted) ? parsed.deleted : [],
  };
  ensurePrimaryAdmin(state);
  return state;
}

async function readRemoteState(): Promise<DirectoryState> {
  const response = await fetch(`https://mantledb.sh/v2/${DIRECTORY_NAMESPACE}/state`, {
    headers: { 'X-Mantle-Key': DIRECTORY_KEY },
  });
  if (response.status === 404) return emptyState();
  if (!response.ok) throw new Error('Could not read the shared account directory');
  return normalizeState((await response.json()) as Partial<DirectoryState>);
}

async function writeRemoteState(state: DirectoryState) {
  const response = await fetch(`https://mantledb.sh/v2/${DIRECTORY_NAMESPACE}/state`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Mantle-Key': DIRECTORY_KEY,
    },
    body: JSON.stringify(state),
  });
  if (!response.ok) throw new Error('Could not save the shared account directory');
}

/** Prefer Mantle shared store whenever possible so local `vercel dev` matches production. */
function shouldUseRemoteDirectory() {
  return Boolean(process.env.VERCEL) || process.env.BOOP_DIRECTORY_REMOTE === '1';
}

async function readState(): Promise<DirectoryState> {
  if (shouldUseRemoteDirectory()) return readRemoteState();
  try {
    const raw = await readFile(storePath(), 'utf8');
    return normalizeState(JSON.parse(raw) as Partial<DirectoryState>);
  } catch {
    return emptyState();
  }
}

async function writeState(state: DirectoryState) {
  if (shouldUseRemoteDirectory()) {
    await writeRemoteState(state);
    return;
  }
  const file = storePath();
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify(state));
}

function withLock<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn);
  queue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

function clip(value: unknown, max: number) {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, max);
}

function phoneOf(value: unknown) {
  const digits = String(value ?? '').replace(/\D/g, '').slice(-10);
  if (!/^[6-9]\d{9}$/.test(digits) && digits !== '9999999999') return null;
  return `+91${digits}`;
}

function hashPassword(password: string) {
  return createHash('sha256').update(password, 'utf8').digest('hex');
}

function json(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

async function readBody(req: IncomingMessage) {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buf.length;
    // Profiles include compressed photo data URLs for cross-device restore.
    if (size > 8_000_000) throw new Error('Request too large');
    chunks.push(buf);
  }
  if (!chunks.length) return {};
  return JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown>;
}

function tokenFrom(req: IncomingMessage) {
  const header = req.headers.authorization ?? '';
  return header.startsWith('Bearer ') ? header.slice(7).trim() : '';
}

function sessionOk(state: DirectoryState, token: string) {
  if (!token) return false;
  const now = Date.now();
  state.sessions = state.sessions.filter((s) => s.expiresAt > now);
  return state.sessions.some((s) => s.token === token);
}

function publicAdmin(admin: DirectoryAdmin) {
  return {
    id: admin.id,
    phone: admin.phone,
    name: admin.name,
    createdAt: admin.createdAt,
    isPrimary: Boolean(admin.isPrimary),
    hasPassword: Boolean(admin.passwordHash),
  };
}

function sanitizeAccount(input: Record<string, unknown>): DirectoryAccount | null {
  const phone = phoneOf(input.phone);
  if (!phone) return null;
  const step = clip(input.onboardingStep, 12);
  const status = clip(input.status, 16);
  const profile =
    input.profile && typeof input.profile === 'object' && !Array.isArray(input.profile)
      ? (input.profile as Record<string, unknown>)
      : undefined;
  return {
    id: clip(input.id, 80) || phone,
    phone,
    email: clip(input.email, 120) || null,
    role: 'user',
    status: status === 'suspended' || status === 'banned' ? status : 'active',
    neighborhood: clip(input.neighborhood, 80) || null,
    city: clip(input.city, 40) || 'Mumbai',
    onboardingStep: step === 'parent' || step === 'prefs' || step === 'done' ? step : 'pet',
    createdAt: clip(input.createdAt, 40) || new Date().toISOString(),
    updatedAt: clip(input.updatedAt, 40) || new Date().toISOString(),
    petName: clip(input.petName, 80) || undefined,
    parentName: clip(input.parentName, 80) || undefined,
    deleted: Boolean(input.deleted),
    ...(profile ? { profile } : {}),
  };
}

function sanitizeDeletion(input: Record<string, unknown>): DirectoryDeletion | null {
  const reason = clip(input.reason, 120);
  const id = clip(input.id, 80);
  if (!reason || !id) return null;
  return {
    id,
    userId: clip(input.userId, 80) || id,
    phone: phoneOf(input.phone),
    email: clip(input.email, 120) || null,
    parentName: clip(input.parentName, 80) || null,
    petName: clip(input.petName, 80) || null,
    reason,
    details: clip(input.details, 500) || null,
    deletedAt: clip(input.deletedAt, 40) || new Date().toISOString(),
  };
}

export async function handleDirectoryRequest(req: IncomingMessage, res: ServerResponse) {
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }
  if (req.method !== 'POST') {
    json(res, 405, { error: 'Use POST' });
    return;
  }

  try {
    const body = await readBody(req);
    const action = clip(body.action, 32);

    if (action === 'admin-login') {
      const phone = phoneOf(body.phone);
      const password = typeof body.password === 'string' ? body.password.trim() : '';
      if (!phone || password.length < 8) {
        json(res, 401, { error: 'Invalid admin phone or password' });
        return;
      }
      const passwordHash = hashPassword(password);
      const token = randomBytes(24).toString('hex');
      const result = await withLock(async () => {
        const state = await readState();
        ensurePrimaryAdmin(state);
        const admin = state.admins[phone];
        if (!admin) return 'auth' as const;
        if (!admin.passwordHash) {
          admin.passwordHash = passwordHash;
        } else if (admin.passwordHash !== passwordHash) {
          return 'auth' as const;
        }
        const now = Date.now();
        state.sessions = state.sessions.filter((s) => s.expiresAt > now).slice(-40);
        state.sessions.push({ token, expiresAt: now + 12 * 60 * 60 * 1000 });
        await writeState(state);
        return 'ok' as const;
      });
      if (result !== 'ok') {
        json(res, 401, { error: 'Invalid admin phone or password' });
        return;
      }
      json(res, 200, { token });
      return;
    }

    if (action === 'sync') {
      const accounts = Array.isArray(body.accounts) ? body.accounts.slice(0, 50) : [];
      const deleted = Array.isArray(body.deleted) ? body.deleted.slice(0, 50) : [];
      await withLock(async () => {
        const state = await readState();
        for (const raw of accounts) {
          if (!raw || typeof raw !== 'object') continue;
          const account = sanitizeAccount(raw as Record<string, unknown>);
          if (!account || state.admins[account.phone]) continue;
          const prev = state.accounts[account.phone];
          // Re-signup / continuing onboarding must revive accounts even if they appear
          // in the deleted audit log. Deleted is history — accounts map is live truth.
          if (prev && prev.updatedAt > account.updatedAt) {
            if (!prev.profile && account.profile) prev.profile = account.profile;
            continue;
          }
          if (!prev && Object.keys(state.accounts).length >= MAX_ACCOUNTS) continue;
          if (prev && (prev.status === 'suspended' || prev.status === 'banned') && account.status === 'active') {
            account.status = prev.status;
          }
          if (!account.profile && prev?.profile) account.profile = prev.profile;
          state.accounts[account.phone] = account;
        }
        for (const raw of deleted) {
          if (!raw || typeof raw !== 'object') continue;
          const row = sanitizeDeletion(raw as Record<string, unknown>);
          if (!row) continue;
          if (state.deleted.some((item) => item.id === row.id)) continue;
          // Audit only — also remove live account if this delete is being synced.
          if (row.phone && state.accounts[row.phone] && !accounts.some((a) => {
            const phone = phoneOf((a as Record<string, unknown>)?.phone);
            return phone === row.phone;
          })) {
            delete state.accounts[row.phone];
          }
          state.deleted.unshift(row);
        }
        state.deleted = state.deleted.slice(0, MAX_DELETED);
        await writeState(state);
      });
      json(res, 200, { ok: true });
      return;
    }

    // Public restore path used after OTP on a new device.
    if (action === 'lookup-account') {
      const phone = phoneOf(body.phone);
      if (!phone) {
        json(res, 400, { error: 'Valid phone required' });
        return;
      }
      const account = await withLock(async () => {
        const state = await readState();
        if (state.admins[phone]) return null;
        return state.accounts[phone] ?? null;
      });
      json(res, 200, { account });
      return;
    }

    if (action === 'list') {
      const token = tokenFrom(req);
      const listed = await withLock(async () => {
        const state = await readState();
        if (!sessionOk(state, token)) return null;
        await writeState(state);
        return {
          accounts: Object.values(state.accounts).filter((a) => !state.admins[a.phone]),
          deleted: state.deleted,
          admins: Object.values(state.admins).map(publicAdmin),
        };
      });
      if (!listed) {
        json(res, 401, { error: 'Sign in again to load accounts from every device.' });
        return;
      }
      json(res, 200, listed);
      return;
    }

    if (action === 'update') {
      const token = tokenFrom(req);
      const phone = phoneOf(body.phone);
      const patch = body.patch && typeof body.patch === 'object' ? (body.patch as Record<string, unknown>) : {};
      const updated = await withLock(async () => {
        const state = await readState();
        if (!sessionOk(state, token)) return 'auth';
        if (!phone || !state.accounts[phone] || state.admins[phone]) return 'missing';
        const account = state.accounts[phone];
        if (patch.status === 'active' || patch.status === 'suspended' || patch.status === 'banned') {
          account.status = patch.status;
        }
        account.role = 'user';
        account.updatedAt = new Date().toISOString();
        await writeState(state);
        return 'ok';
      });
      if (updated === 'auth') {
        json(res, 401, { error: 'Sign in again to update this account.' });
        return;
      }
      json(res, 200, { ok: updated === 'ok' });
      return;
    }

    if (action === 'delete-account') {
      const token = tokenFrom(req);
      const phone = phoneOf(body.phone);
      const reason = clip(body.reason, 120) || 'Deleted by admin';
      const deleted = await withLock(async () => {
        const state = await readState();
        if (!sessionOk(state, token)) return 'auth' as const;
        if (!phone || state.admins[phone]) return 'missing' as const;
        const account = state.accounts[phone];
        const alreadyLogged = state.deleted.some((item) => item.phone === phone);
        if (!alreadyLogged) {
          state.deleted.unshift({
            id: `del_${randomBytes(6).toString('hex')}`,
            userId: account?.id || phone,
            phone,
            email: account?.email ?? null,
            parentName: account?.parentName ?? null,
            petName: account?.petName ?? null,
            reason,
            details: null,
            deletedAt: new Date().toISOString(),
          });
          state.deleted = state.deleted.slice(0, MAX_DELETED);
        }
        if (account) delete state.accounts[phone];
        await writeState(state);
        return 'ok' as const;
      });
      if (deleted === 'auth') {
        json(res, 401, { error: 'Sign in again to delete this account.' });
        return;
      }
      json(res, 200, { ok: deleted === 'ok' });
      return;
    }

    if (action === 'list-admins') {
      const token = tokenFrom(req);
      const listed = await withLock(async () => {
        const state = await readState();
        if (!sessionOk(state, token)) return null;
        ensurePrimaryAdmin(state);
        await writeState(state);
        return Object.values(state.admins)
          .map(publicAdmin)
          .sort(
            (a, b) =>
              Number(Boolean(b.isPrimary)) - Number(Boolean(a.isPrimary)) || a.createdAt.localeCompare(b.createdAt),
          );
      });
      if (!listed) {
        json(res, 401, { error: 'Sign in again to manage admins.' });
        return;
      }
      json(res, 200, { admins: listed });
      return;
    }

    if (action === 'create-admin') {
      const token = tokenFrom(req);
      const phone = phoneOf(body.phone);
      const password = typeof body.password === 'string' ? body.password.trim() : '';
      const name = clip(body.name, 80) || null;
      if (!phone || password.length < 8) {
        json(res, 400, { error: 'Phone and password (min 8 characters) are required' });
        return;
      }
      const created = await withLock(async () => {
        const state = await readState();
        if (!sessionOk(state, token)) return 'auth' as const;
        ensurePrimaryAdmin(state);
        if (state.admins[phone]) return 'exists' as const;
        if (state.accounts[phone]) return 'user' as const;
        if (Object.keys(state.admins).length >= MAX_ADMINS) return 'limit' as const;
        const admin: DirectoryAdmin = {
          id: `admin_${randomBytes(6).toString('hex')}`,
          phone,
          name,
          passwordHash: hashPassword(password),
          createdAt: new Date().toISOString(),
        };
        state.admins[phone] = admin;
        await writeState(state);
        return publicAdmin(admin);
      });
      if (created === 'auth') {
        json(res, 401, { error: 'Sign in again to add an admin.' });
        return;
      }
      if (created === 'exists') {
        json(res, 400, { error: 'That phone is already an admin' });
        return;
      }
      if (created === 'user') {
        json(res, 400, { error: 'That phone belongs to a parent account. Use a different number for staff.' });
        return;
      }
      if (created === 'limit') {
        json(res, 400, { error: 'Admin limit reached' });
        return;
      }
      json(res, 200, { admin: created });
      return;
    }

    if (action === 'remove-admin') {
      const token = tokenFrom(req);
      const adminId = clip(body.adminId, 80);
      const phone = phoneOf(body.phone);
      const removed = await withLock(async () => {
        const state = await readState();
        if (!sessionOk(state, token)) return 'auth' as const;
        const admin =
          Object.values(state.admins).find((a) => a.id === adminId) ||
          (phone ? state.admins[phone] : undefined);
        if (!admin) return 'missing' as const;
        if (admin.isPrimary) return 'primary' as const;
        delete state.admins[admin.phone];
        await writeState(state);
        return 'ok' as const;
      });
      if (removed === 'auth') {
        json(res, 401, { error: 'Sign in again to remove an admin.' });
        return;
      }
      if (removed === 'primary') {
        json(res, 400, { error: 'Cannot delete the primary admin' });
        return;
      }
      json(res, 200, { ok: removed === 'ok' });
      return;
    }

    if (action === 'reset-admin-password') {
      const token = tokenFrom(req);
      const adminId = clip(body.adminId, 80);
      const phone = phoneOf(body.phone);
      const password = typeof body.password === 'string' ? body.password.trim() : '';
      if (password.length < 8) {
        json(res, 400, { error: 'Password must be at least 8 characters' });
        return;
      }
      const reset = await withLock(async () => {
        const state = await readState();
        if (!sessionOk(state, token)) return 'auth' as const;
        const admin =
          Object.values(state.admins).find((a) => a.id === adminId) ||
          (phone ? state.admins[phone] : undefined);
        if (!admin) return 'missing' as const;
        admin.passwordHash = hashPassword(password);
        await writeState(state);
        return 'ok' as const;
      });
      if (reset === 'auth') {
        json(res, 401, { error: 'Sign in again to reset a password.' });
        return;
      }
      json(res, 200, { ok: reset === 'ok' });
      return;
    }

    json(res, 400, { error: 'Unknown directory action' });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Directory request failed';
    json(res, 400, { error: message });
  }
}
