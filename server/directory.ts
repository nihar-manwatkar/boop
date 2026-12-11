import { randomBytes } from 'node:crypto';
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
  isVerified: boolean;
  createdAt: string;
  updatedAt: string;
  petName?: string;
  parentName?: string;
  deleted?: boolean;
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
  deleted: DirectoryDeletion[];
}

const ADMIN_PHONE = '+919999999999';
const MAX_ACCOUNTS = 2000;
const MAX_DELETED = 2000;

let queue: Promise<unknown> = Promise.resolve();

function storePath() {
  if (process.env.VERCEL) return path.join('/tmp', 'boop-directory.json');
  return path.join(process.cwd(), '.data', 'boop-directory.json');
}

function emptyState(): DirectoryState {
  return { sessions: [], accounts: {}, deleted: [] };
}

const DIRECTORY_NAMESPACE = 'boop-admin-directory-ce87';
const DIRECTORY_KEY = '51bb2a5af8469f7f31022346f8601caa9e1d41b8449855d0c30458cafa0c7c8b';

function normalizeState(parsed: Partial<DirectoryState> | null | undefined): DirectoryState {
  return {
    sessions: Array.isArray(parsed?.sessions) ? parsed.sessions : [],
    accounts: parsed?.accounts && typeof parsed.accounts === 'object' ? parsed.accounts : {},
    deleted: Array.isArray(parsed?.deleted) ? parsed.deleted : [],
  };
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

async function readState(): Promise<DirectoryState> {
  if (process.env.VERCEL) return readRemoteState();
  try {
    const raw = await readFile(storePath(), 'utf8');
    return normalizeState(JSON.parse(raw) as DirectoryState);
  } catch {
    return emptyState();
  }
}

async function writeState(state: DirectoryState) {
  if (process.env.VERCEL) {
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
    if (size > 200_000) throw new Error('Request too large');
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

function sanitizeAccount(input: Record<string, unknown>): DirectoryAccount | null {
  const phone = phoneOf(input.phone);
  if (!phone) return null;
  const step = clip(input.onboardingStep, 12);
  const status = clip(input.status, 16);
  const role = phone === ADMIN_PHONE ? 'admin' : 'user';
  return {
    id: clip(input.id, 80) || phone,
    phone,
    email: clip(input.email, 120) || null,
    role,
    status: status === 'suspended' || status === 'banned' ? status : 'active',
    neighborhood: clip(input.neighborhood, 80) || null,
    city: clip(input.city, 40) || 'Mumbai',
    onboardingStep: step === 'parent' || step === 'prefs' || step === 'done' ? step : 'pet',
    isVerified: Boolean(input.isVerified),
    createdAt: clip(input.createdAt, 40) || new Date().toISOString(),
    updatedAt: clip(input.updatedAt, 40) || new Date().toISOString(),
    petName: clip(input.petName, 80) || undefined,
    parentName: clip(input.parentName, 80) || undefined,
    deleted: Boolean(input.deleted),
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
      if (phone !== ADMIN_PHONE || password.length < 8) {
        json(res, 401, { error: 'Invalid admin phone or password' });
        return;
      }
      const token = randomBytes(24).toString('hex');
      await withLock(async () => {
        const state = await readState();
        const now = Date.now();
        state.sessions = state.sessions.filter((s) => s.expiresAt > now).slice(-40);
        state.sessions.push({ token, expiresAt: now + 12 * 60 * 60 * 1000 });
        await writeState(state);
      });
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
          if (!account || account.phone === ADMIN_PHONE) continue;
          const prev = state.accounts[account.phone];
          if (prev && prev.updatedAt > account.updatedAt) continue;
          if (!prev && Object.keys(state.accounts).length >= MAX_ACCOUNTS) continue;
          // Keep an admin status change unless this update is newer profile data from the owner.
          if (prev && (prev.status === 'suspended' || prev.status === 'banned') && account.status === 'active') {
            account.status = prev.status;
          }
          state.accounts[account.phone] = account;
        }
        for (const raw of deleted) {
          if (!raw || typeof raw !== 'object') continue;
          const row = sanitizeDeletion(raw as Record<string, unknown>);
          if (!row) continue;
          if (state.deleted.some((item) => item.id === row.id)) continue;
          state.deleted.unshift(row);
        }
        state.deleted = state.deleted.slice(0, MAX_DELETED);
        await writeState(state);
      });
      json(res, 200, { ok: true });
      return;
    }

    if (action === 'list') {
      const token = tokenFrom(req);
      const listed = await withLock(async () => {
        const state = await readState();
        if (!sessionOk(state, token)) return null;
        await writeState(state);
        return {
          accounts: Object.values(state.accounts),
          deleted: state.deleted,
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
        if (!phone || !state.accounts[phone]) return 'missing';
        const account = state.accounts[phone];
        if (patch.status === 'active' || patch.status === 'suspended' || patch.status === 'banned') {
          account.status = patch.status;
        }
        if (typeof patch.isVerified === 'boolean') account.isVerified = patch.isVerified;
        if (patch.role === 'admin' || patch.role === 'user') account.role = patch.role;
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

    json(res, 400, { error: 'Unknown directory action' });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Directory request failed';
    json(res, 400, { error: message });
  }
}