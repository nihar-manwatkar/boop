import { readdir, readFile } from 'node:fs/promises';
import pg from 'pg';

const databaseUrl = process.env.DATABASE_URL?.trim() ?? '';
const onVercel = process.env.VERCEL === '1';

const cache = globalThis as unknown as {
  dbPool?: pg.Pool;
  dbLocal?: Promise<import('@electric-sql/pglite').PGlite>;
};

export function hasDatabaseUrl(): boolean {
  return databaseUrl !== '';
}

export function getDatabaseMode(): 'postgres' | 'pglite' | 'missing' {
  if (databaseUrl !== '') return 'postgres';
  if (onVercel || process.env.NODE_ENV === 'production') return 'missing';
  return 'pglite';
}

export async function sql<T = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  if (databaseUrl !== '') {
    cache.dbPool ??= new pg.Pool({
      connectionString: databaseUrl,
      max: 5,
      ssl: databaseUrl.includes('localhost') || databaseUrl.includes('127.0.0.1')
        ? undefined
        : { rejectUnauthorized: false },
    });
    return (await cache.dbPool.query(text, params)).rows as T[];
  }

  if (onVercel || process.env.NODE_ENV === 'production') {
    throw new Error(
      'Database is not connected yet. Finish the one-click publish setup so Boop can store users and matches.',
    );
  }

  cache.dbLocal ??= startLocal().catch((error: unknown) => {
    cache.dbLocal = undefined;
    throw error;
  });

  return (await (await cache.dbLocal).query<T>(text, params)).rows;
}

async function startLocal() {
  // Load PGlite only for local/dev so Vercel cold starts do not crash on WASM import.
  const { PGlite } = await import('@electric-sql/pglite');
  const db = new PGlite('.pglite');
  try {
    await db.exec('create table if not exists schema_migrations (name text primary key)');
    const done = new Set(
      (await db.query<{ name: string }>('select name from schema_migrations')).rows.map((r) => r.name),
    );
    const files = (await readdir('migrations').catch(() => [])).filter((f) => f.endsWith('.sql')).sort();
    for (const file of files.filter((f) => !done.has(f))) {
      const migration = await readFile(`migrations/${file}`, 'utf8');
      await db.transaction(async (tx) => {
        await tx.exec(migration);
        await tx.query('insert into schema_migrations (name) values ($1)', [file]);
      });
    }
    return db;
  } catch (error) {
    await db.close().catch(() => undefined);
    throw error;
  }
}
