import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import runtimeDb from './runtime-db.json';
import { TEST_COHORT } from '../src/data/testCohort.ts';
import type { AlphaState, StoredPhoto, StoredUser } from './types.ts';

const { Pool } = pg;

export function emptyState(): AlphaState {
  return {
    users: {},
    sessions: [],
    otps: [],
    swipes: [],
    matches: [],
    messages: [],
    notifications: [],
    reports: [],
    blocks: [],
    events: [],
    rates: [],
    adminPasswordHash: null,
    adminClaimedAt: null,
  };
}

function seedUser(profile: (typeof TEST_COHORT)[number]): StoredUser {
  return {
    id: profile.userId,
    phone: profile.phone,
    role: 'user',
    status: 'active',
    city: 'Mumbai',
    neighborhood: profile.neighborhood,
    onboardingStep: 'done',
    notificationsEnabled: true,
    isVerified: true,
    isTestCohort: true,
    cohortDistanceKm: profile.distanceKm,
    createdAt: '2026-12-01T04:30:00.000Z',
    pet: {
      id: profile.petId,
      name: profile.pet.name,
      breed: profile.pet.breed,
      age: profile.pet.age,
      size: profile.pet.size,
      energy: profile.pet.energy,
      trainingLevel: profile.pet.trainingLevel,
      bio: profile.pet.bio,
      traits: profile.pet.traits,
      purposes: profile.pet.purposes,
      photos: profile.pet.photos,
    },
    parent: {
      name: profile.parent.name,
      age: profile.parent.age,
      interests: profile.parent.interests,
      bio: profile.parent.bio,
      photo: profile.parent.photo,
    },
    prefs: { maxDistanceKm: 12, purposes: [] },
  };
}

export function ensureSeed(state: AlphaState): AlphaState {
  if (!state.users.user_admin_boop) {
    state.users.user_admin_boop = {
      id: 'user_admin_boop',
      phone: '+919999999999',
      email: 'admin@boop.app',
      role: 'admin',
      status: 'active',
      city: 'Mumbai',
      neighborhood: 'Mumbai',
      onboardingStep: 'done',
      notificationsEnabled: true,
      isVerified: true,
      createdAt: '2026-12-01T04:00:00.000Z',
    };
  }
  for (const profile of TEST_COHORT) {
    if (!state.users[profile.userId]) state.users[profile.userId] = seedUser(profile);
  }
  state.sessions ??= [];
  state.otps ??= [];
  state.swipes ??= [];
  state.matches ??= [];
  state.messages ??= [];
  state.notifications ??= [];
  state.reports ??= [];
  state.blocks ??= [];
  state.events ??= [];
  state.rates ??= [];
  state.adminPasswordHash ??= null;
  state.adminClaimedAt ??= null;
  return state;
}

function runtimeDatabase(): { url: string; claimUrl: string; expiresAt: string } {
  try {
    const file = path.join(path.dirname(fileURLToPath(import.meta.url)), 'runtime-db.json');
    const parsed = JSON.parse(readFileSync(file, 'utf8')) as { url?: string; claimUrl?: string; expiresAt?: string };
    return { url: parsed.url || '', claimUrl: parsed.claimUrl || '', expiresAt: parsed.expiresAt || '' };
  } catch {
    const parsed = runtimeDb as { url?: string; claimUrl?: string; expiresAt?: string };
    return { url: parsed.url || '', claimUrl: parsed.claimUrl || '', expiresAt: parsed.expiresAt || '' };
  }
}

export function databaseClaimInfo(): { claimUrl: string; expiresAt: string } | null {
  const runtime = runtimeDatabase();
  if (!runtime.claimUrl || process.env.DATABASE_URL || process.env.POSTGRES_URL) return null;
  return { claimUrl: runtime.claimUrl, expiresAt: runtime.expiresAt };
}

function databaseUrl(): string | undefined {
  return (
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.POSTGRES_PRISMA_URL ||
    process.env.DATABASE_URL_UNPOOLED ||
    process.env.POSTGRES_URL_NON_POOLING ||
    runtimeDatabase().url ||
    undefined
  );
}

export function databaseConfigured(): boolean {
  return Boolean(databaseUrl()) || !process.env.VERCEL;
}

let pool: pg.Pool | null = null;
let schemaReady: Promise<void> | null = null;

function getPool(): pg.Pool {
  const url = databaseUrl();
  if (!url) {
    throw new Error('Shared database is not connected yet.');
  }
  if (!pool) {
    const local = /localhost|127\.0\.0\.1/.test(url);
    pool = new Pool({
      connectionString: url,
      max: 3,
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 12_000,
      ssl: local ? undefined : { rejectUnauthorized: false },
    });
  }
  return pool;
}

async function ensureSchema() {
  if (!schemaReady) {
    schemaReady = (async () => {
      const db = getPool();
      await db.query(`
        create table if not exists alpha_state (
          id integer primary key,
          data jsonb not null,
          updated_at timestamptz not null default now()
        )
      `);
      await db.query(`
        create table if not exists alpha_photos (
          id text primary key,
          owner_id text not null,
          content_type text not null,
          bytes bytea not null,
          created_at timestamptz not null default now()
        )
      `);
      await db.query(
        `insert into alpha_state (id, data) values (1, $1::jsonb) on conflict (id) do nothing`,
        [JSON.stringify(ensureSeed(emptyState()))],
      );
    })().catch((error) => {
      schemaReady = null;
      throw error;
    });
  }
  await schemaReady;
}

const dataFile = process.env.BOOP_DATA_FILE || path.join(process.cwd(), '.data', 'boop-alpha.json');
const photoDir = process.env.BOOP_PHOTO_DIR || path.join(process.cwd(), '.data', 'photos');

let fileChain: Promise<unknown> = Promise.resolve();

function withFileLock<T>(fn: () => Promise<T>): Promise<T> {
  const run = fileChain.then(fn, fn);
  fileChain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

async function readFileState(): Promise<AlphaState> {
  try {
    const raw = await readFile(dataFile, 'utf8');
    return ensureSeed(JSON.parse(raw) as AlphaState);
  } catch {
    return ensureSeed(emptyState());
  }
}

async function writeFileState(state: AlphaState) {
  await mkdir(path.dirname(dataFile), { recursive: true });
  await writeFile(dataFile, JSON.stringify(state));
}

function postgresEnabled(): boolean {
  return Boolean(databaseUrl());
}

export async function withState<T>(fn: (state: AlphaState) => Promise<T> | T): Promise<T> {
  if (postgresEnabled()) {
    await ensureSchema();
    const client = await getPool().connect();
    try {
      await client.query('begin');
      const result = await client.query('select data from alpha_state where id = 1 for update');
      const state = ensureSeed((result.rows[0]?.data as AlphaState) ?? emptyState());
      const value = await fn(state);
      await client.query('update alpha_state set data = $1::jsonb, updated_at = now() where id = 1', [
        JSON.stringify(state),
      ]);
      await client.query('commit');
      return value;
    } catch (error) {
      await client.query('rollback').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }

  if (process.env.VERCEL) {
    throw new Error('Shared database is not connected yet.');
  }

  return withFileLock(async () => {
    const state = await readFileState();
    const value = await fn(state);
    await writeFileState(state);
    return value;
  });
}

export async function savePhoto(photo: StoredPhoto): Promise<void> {
  if (postgresEnabled()) {
    await ensureSchema();
    await getPool().query(
      `insert into alpha_photos (id, owner_id, content_type, bytes) values ($1, $2, $3, $4)
       on conflict (id) do update set bytes = excluded.bytes, content_type = excluded.content_type`,
      [photo.id, photo.ownerId, photo.contentType, photo.bytes],
    );
    return;
  }
  if (process.env.VERCEL) throw new Error('Shared database is not connected yet.');
  await mkdir(photoDir, { recursive: true });
  await writeFile(
    path.join(photoDir, `${photo.id}.json`),
    JSON.stringify({
      id: photo.id,
      ownerId: photo.ownerId,
      contentType: photo.contentType,
      bytes: photo.bytes.toString('base64'),
    }),
  );
}

export async function readPhoto(id: string): Promise<StoredPhoto | null> {
  if (!/^[a-zA-Z0-9_-]+$/.test(id)) return null;
  if (postgresEnabled()) {
    await ensureSchema();
    const result = await getPool().query(
      'select id, owner_id, content_type, bytes from alpha_photos where id = $1',
      [id],
    );
    const row = result.rows[0];
    if (!row) return null;
    return {
      id: row.id,
      ownerId: row.owner_id,
      contentType: row.content_type,
      bytes: Buffer.isBuffer(row.bytes) ? row.bytes : Buffer.from(row.bytes),
    };
  }
  try {
    const raw = await readFile(path.join(photoDir, `${id}.json`), 'utf8');
    const parsed = JSON.parse(raw) as { id: string; ownerId: string; contentType: string; bytes: string };
    return { ...parsed, bytes: Buffer.from(parsed.bytes, 'base64') };
  } catch {
    return null;
  }
}

export function storageKind(): 'postgres' | 'local-file' | 'unconfigured' {
  if (postgresEnabled()) return 'postgres';
  if (process.env.VERCEL) return 'unconfigured';
  return 'local-file';
}
