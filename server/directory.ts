import { createHash, randomBytes } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import { hostPhoto, hostPhotos } from './photos.js';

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

interface DirectorySession {
  token: string;
  expiresAt: number;
  /** Legacy sessions without kind are treated as admin. */
  kind?: 'admin' | 'user';
  phone?: string;
}

interface DirectoryOtp {
  code: string;
  expiresAt: number;
}

interface DirectoryState {
  sessions: DirectorySession[];
  otps: Record<string, DirectoryOtp>;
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
    otps: {},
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
    otps: parsed?.otps && typeof parsed.otps === 'object' ? parsed.otps : {},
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

function stripInlinePhotoData(value: unknown): unknown {
  if (typeof value === 'string') {
    if (value.startsWith('data:')) return '';
    return value;
  }
  if (Array.isArray(value)) return value.map(stripInlinePhotoData).filter((item) => item !== '');
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
      out[key] = stripInlinePhotoData(nested);
    }
    return out;
  }
  return value;
}

/** Keep the shared directory under Mantle's size ceiling. */
function compactState(state: DirectoryState) {
  pruneSessions(state);
  state.deleted = (state.deleted || []).slice(0, 300);
  for (const account of Object.values(state.accounts)) {
    if (!account.profile) continue;
    account.profile = stripInlinePhotoData(account.profile) as Record<string, unknown>;
    const pet =
      account.profile.pet && typeof account.profile.pet === 'object'
        ? (account.profile.pet as Record<string, unknown>)
        : null;
    if (pet && Array.isArray(pet.photos)) {
      pet.photos = pet.photos.filter((p) => typeof p === 'string' && /^https:\/\//i.test(p)).slice(0, 6);
    }
    const parent =
      account.profile.parent && typeof account.profile.parent === 'object'
        ? (account.profile.parent as Record<string, unknown>)
        : null;
    if (parent && typeof parent.photo === 'string' && !/^https:\/\//i.test(parent.photo)) {
      delete parent.photo;
    }
  }
}

async function writeRemoteState(state: DirectoryState) {
  compactState(state);
  const response = await fetch(`https://mantledb.sh/v2/${DIRECTORY_NAMESPACE}/state`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Mantle-Key': DIRECTORY_KEY,
    },
    body: JSON.stringify(state),
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(
      detail
        ? `Could not save the shared account directory (${response.status}): ${detail.slice(0, 180)}`
        : 'Could not save the shared account directory',
    );
  }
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
  compactState(state);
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

function pruneSessions(state: DirectoryState) {
  const now = Date.now();
  state.sessions = state.sessions.filter((s) => s.expiresAt > now).slice(-80);
  if (state.otps) {
    for (const [phone, otp] of Object.entries(state.otps)) {
      if (!otp || otp.expiresAt <= now) delete state.otps[phone];
    }
  }
}

function sessionOk(state: DirectoryState, token: string) {
  if (!token) return false;
  pruneSessions(state);
  return state.sessions.some((s) => s.token === token && (s.kind === 'admin' || !s.kind));
}

function findUserSession(state: DirectoryState, token: string): DirectorySession | null {
  if (!token) return null;
  pruneSessions(state);
  return state.sessions.find((s) => s.token === token && s.kind === 'user') ?? null;
}

function makeOtpCode() {
  return String(randomBytes(3).readUIntBE(0, 3) % 1_000_000).padStart(6, '0');
}

function publicProfile(account: DirectoryAccount): Record<string, unknown> {
  const base = {
    id: account.id,
    phone: account.phone,
    email: account.email,
    role: 'user' as const,
    status: account.status,
    city: account.city,
    neighborhood: account.neighborhood,
    onboardingStep: account.onboardingStep,
    createdAt: account.createdAt,
  };
  if (account.profile && typeof account.profile === 'object') {
    return {
      ...account.profile,
      ...base,
      notificationsEnabled:
        account.profile.notificationsEnabled === undefined
          ? true
          : Boolean(account.profile.notificationsEnabled),
    };
  }
  return { ...base, notificationsEnabled: true };
}

function touchAccount(account: DirectoryAccount, profile: Record<string, unknown>) {
  account.updatedAt = new Date().toISOString();
  account.profile = profile;
  account.onboardingStep =
    profile.onboardingStep === 'parent' || profile.onboardingStep === 'prefs' || profile.onboardingStep === 'done'
      ? profile.onboardingStep
      : account.onboardingStep;
  if (typeof profile.neighborhood === 'string') {
    account.neighborhood = clip(profile.neighborhood, 80) || null;
  }
  const pet = profile.pet && typeof profile.pet === 'object' ? (profile.pet as Record<string, unknown>) : null;
  const parent =
    profile.parent && typeof profile.parent === 'object' ? (profile.parent as Record<string, unknown>) : null;
  if (pet && typeof pet.name === 'string') account.petName = clip(pet.name, 80) || undefined;
  if (parent && typeof parent.name === 'string') account.parentName = clip(parent.name, 80) || undefined;
}

function ensureParentAccount(state: DirectoryState, phone: string): DirectoryAccount {
  const existing = state.accounts[phone];
  if (existing) return existing;
  if (Object.keys(state.accounts).length >= MAX_ACCOUNTS) {
    throw new Error('Account limit reached');
  }
  const id = `user_${randomBytes(6).toString('hex')}`;
  const now = new Date().toISOString();
  const account: DirectoryAccount = {
    id,
    phone,
    email: null,
    role: 'user',
    status: 'active',
    neighborhood: null,
    city: 'Mumbai',
    onboardingStep: 'pet',
    createdAt: now,
    updatedAt: now,
    profile: {
      id,
      phone,
      role: 'user',
      status: 'active',
      city: 'Mumbai',
      onboardingStep: 'pet',
      notificationsEnabled: true,
      createdAt: now,
    },
  };
  state.accounts[phone] = account;
  return account;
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
        pruneSessions(state);
        state.sessions.push({
          token,
          expiresAt: now + 12 * 60 * 60 * 1000,
          kind: 'admin',
          phone,
        });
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

    if (action === 'user-request-otp') {
      const phone = phoneOf(body.phone);
      if (!phone) {
        json(res, 400, { error: 'Valid phone required' });
        return;
      }
      const code = makeOtpCode();
      const result = await withLock(async () => {
        const state = await readState();
        if (state.admins[phone]) return 'staff' as const;
        pruneSessions(state);
        state.otps[phone] = { code, expiresAt: Date.now() + 10 * 60 * 1000 };
        await writeState(state);
        return 'ok' as const;
      });
      if (result === 'staff') {
        json(res, 400, { error: 'This number is a staff admin login. Open /admin instead.' });
        return;
      }
      json(res, 200, { ok: true, demoCode: code });
      return;
    }

    if (action === 'user-verify-otp') {
      const phone = phoneOf(body.phone);
      const code = clip(body.code, 12);
      if (!phone || !code) {
        json(res, 400, { error: 'Phone and OTP required' });
        return;
      }
      const token = randomBytes(24).toString('hex');
      const verified = await withLock(async () => {
        const state = await readState();
        if (state.admins[phone]) return { error: 'staff' as const };
        const otp = state.otps[phone];
        if (!otp || otp.expiresAt <= Date.now() || otp.code !== code) {
          return { error: 'otp' as const };
        }
        delete state.otps[phone];
        const account = ensureParentAccount(state, phone);
        if (account.status === 'banned' || account.status === 'suspended') {
          return { error: 'status' as const, status: account.status };
        }
        pruneSessions(state);
        state.sessions.push({
          token,
          expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000,
          kind: 'user',
          phone,
        });
        await writeState(state);
        return { error: null, profile: publicProfile(account) };
      });
      if (verified.error === 'staff') {
        json(res, 400, { error: 'This number is a staff admin login. Open /admin instead.' });
        return;
      }
      if (verified.error === 'otp') {
        json(res, 401, { error: 'Invalid or expired OTP. Request a new code.' });
        return;
      }
      if (verified.error === 'status') {
        json(res, 403, { error: `Account is ${verified.status}. Contact support.` });
        return;
      }
      json(res, 200, { token, profile: verified.profile });
      return;
    }

    if (action === 'user-me') {
      const token = tokenFrom(req);
      const result = await withLock(async () => {
        const state = await readState();
        const session = findUserSession(state, token);
        if (!session?.phone) return null;
        const account = state.accounts[session.phone];
        if (!account || state.admins[session.phone]) return null;
        await writeState(state);
        return publicProfile(account);
      });
      if (!result) {
        json(res, 401, { error: 'Sign in again' });
        return;
      }
      json(res, 200, { profile: result });
      return;
    }

    if (action === 'user-logout') {
      const token = tokenFrom(req);
      await withLock(async () => {
        const state = await readState();
        state.sessions = state.sessions.filter((s) => s.token !== token);
        await writeState(state);
      });
      json(res, 200, { ok: true });
      return;
    }

    if (action === 'user-upload-photo') {
      const token = tokenFrom(req);
      const authed = await withLock(async () => {
        const state = await readState();
        const session = findUserSession(state, token);
        if (!session?.phone || !state.accounts[session.phone]) return false;
        await writeState(state);
        return true;
      });
      if (!authed) {
        json(res, 401, { error: 'Sign in again' });
        return;
      }
      const source = typeof body.dataUrl === 'string' ? body.dataUrl : typeof body.photo === 'string' ? body.photo : '';
      if (!source) {
        json(res, 400, { error: 'Photo required' });
        return;
      }
      const url = await hostPhoto(source);
      json(res, 200, { url });
      return;
    }

    if (action === 'user-save-pet') {
      const token = tokenFrom(req);
      const rawPhotos = Array.isArray(body.photos)
        ? body.photos.filter((p): p is string => typeof p === 'string').slice(0, 6)
        : [];
      // Host photos outside the Mantle lock — data URLs cannot fit in directory state.
      let hostedPhotos: string[] = [];
      try {
        hostedPhotos = await hostPhotos(rawPhotos);
      } catch (error) {
        json(res, 400, {
          error: error instanceof Error ? error.message : 'Could not upload pet photos',
        });
        return;
      }
      const saved = await withLock(async () => {
        const state = await readState();
        const session = findUserSession(state, token);
        if (!session?.phone) return 'auth' as const;
        const account = state.accounts[session.phone];
        if (!account) return 'auth' as const;
        const profile = publicProfile(account);
        const existingPet =
          profile.pet && typeof profile.pet === 'object' ? (profile.pet as Record<string, unknown>) : {};
        profile.pet = {
          id: typeof existingPet.id === 'string' ? existingPet.id : `pet_${randomBytes(6).toString('hex')}`,
          name: clip(body.name, 80),
          breed: clip(body.breed, 80),
          age: Number(body.age) || 0,
          size: clip(body.size, 16) || 'medium',
          energy: clip(body.energy, 16) || 'moderate',
          trainingLevel: clip(body.trainingLevel, 32) || 'some',
          bio: clip(body.bio, 500),
          traits: Array.isArray(body.traits)
            ? body.traits.filter((t): t is string => typeof t === 'string').slice(0, 12).map((t) => clip(t, 40))
            : [],
          purposes: Array.isArray(body.purposes)
            ? body.purposes.filter((t): t is string => typeof t === 'string').slice(0, 8).map((t) => clip(t, 40))
            : [],
          photos: hostedPhotos,
        };
        profile.onboardingStep = 'parent';
        touchAccount(account, profile);
        await writeState(state);
        return publicProfile(account);
      });
      if (saved === 'auth') {
        json(res, 401, { error: 'Sign in again' });
        return;
      }
      json(res, 200, { profile: saved });
      return;
    }

    if (action === 'user-save-parent') {
      const token = tokenFrom(req);
      let hostedPhoto: string | undefined;
      if (typeof body.photo === 'string' && body.photo.trim()) {
        try {
          hostedPhoto = await hostPhoto(body.photo);
        } catch (error) {
          json(res, 400, {
            error: error instanceof Error ? error.message : 'Could not upload profile photo',
          });
          return;
        }
      }
      const saved = await withLock(async () => {
        const state = await readState();
        const session = findUserSession(state, token);
        if (!session?.phone) return 'auth' as const;
        const account = state.accounts[session.phone];
        if (!account) return 'auth' as const;
        const profile = publicProfile(account);
        profile.parent = {
          name: clip(body.name, 80),
          age: Number(body.age) || 0,
          gender: clip(body.gender, 40) || undefined,
          interests: Array.isArray(body.interests)
            ? body.interests.filter((t): t is string => typeof t === 'string').slice(0, 12).map((t) => clip(t, 40))
            : [],
          bio: clip(body.bio, 500),
          ...(hostedPhoto ? { photo: hostedPhoto } : {}),
        };
        profile.neighborhood = clip(body.neighborhood, 80) || 'Mumbai';
        if (typeof body.latitude === 'number') profile.latitude = body.latitude;
        if (typeof body.longitude === 'number') profile.longitude = body.longitude;
        profile.onboardingStep = 'prefs';
        touchAccount(account, profile);
        await writeState(state);
        return publicProfile(account);
      });
      if (saved === 'auth') {
        json(res, 401, { error: 'Sign in again' });
        return;
      }
      json(res, 200, { profile: saved });
      return;
    }

    if (action === 'user-save-prefs') {
      const token = tokenFrom(req);
      const saved = await withLock(async () => {
        const state = await readState();
        const session = findUserSession(state, token);
        if (!session?.phone) return 'auth' as const;
        const account = state.accounts[session.phone];
        if (!account) return 'auth' as const;
        const profile = publicProfile(account);
        profile.prefs = {
          maxDistanceKm: Number(body.maxDistanceKm) || 10,
          purposes: Array.isArray(body.purposes)
            ? body.purposes.filter((t): t is string => typeof t === 'string').slice(0, 8).map((t) => clip(t, 40))
            : [],
          minPetAge: body.minPetAge === undefined ? undefined : Number(body.minPetAge),
          maxPetAge: body.maxPetAge === undefined ? undefined : Number(body.maxPetAge),
        };
        if (body.notificationsEnabled !== undefined) {
          profile.notificationsEnabled = Boolean(body.notificationsEnabled);
        }
        profile.onboardingStep = 'done';
        touchAccount(account, profile);
        await writeState(state);
        return publicProfile(account);
      });
      if (saved === 'auth') {
        json(res, 401, { error: 'Sign in again' });
        return;
      }
      json(res, 200, { profile: saved });
      return;
    }

    if (action === 'user-delete') {
      const token = tokenFrom(req);
      const reason = clip(body.reason, 120) || 'Deleted by user';
      const details = clip(body.details, 500) || null;
      const deleted = await withLock(async () => {
        const state = await readState();
        const session = findUserSession(state, token);
        if (!session?.phone) return 'auth' as const;
        const phone = session.phone;
        const account = state.accounts[phone];
        if (!account) return 'auth' as const;
        state.deleted.unshift({
          id: `del_${randomBytes(6).toString('hex')}`,
          userId: account.id,
          phone,
          email: account.email ?? null,
          parentName: account.parentName ?? null,
          petName: account.petName ?? null,
          reason,
          details,
          deletedAt: new Date().toISOString(),
        });
        state.deleted = state.deleted.slice(0, MAX_DELETED);
        delete state.accounts[phone];
        state.sessions = state.sessions.filter((s) => !(s.kind === 'user' && s.phone === phone));
        await writeState(state);
        return 'ok' as const;
      });
      if (deleted === 'auth') {
        json(res, 401, { error: 'Sign in again' });
        return;
      }
      json(res, 200, { ok: true });
      return;
    }

    if (action === 'list-discover') {
      const exclude = phoneOf(body.phone);
      const profiles = await withLock(async () => {
        const state = await readState();
        return Object.values(state.accounts)
          .filter((account) => {
            if (state.admins[account.phone]) return false;
            if (exclude && account.phone === exclude) return false;
            if (account.status !== 'active') return false;
            if (account.onboardingStep !== 'done') return false;
            const profile = account.profile;
            if (!profile || typeof profile !== 'object') return false;
            return Boolean((profile as { pet?: unknown }).pet);
          })
          .map((account) => publicProfile(account));
      });
      json(res, 200, { profiles });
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
        state.sessions = state.sessions.filter((s) => !(s.kind === 'user' && s.phone === phone));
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
