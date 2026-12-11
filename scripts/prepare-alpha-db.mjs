import { writeFile } from 'node:fs/promises';
import path from 'node:path';

const out = path.join(process.cwd(), 'server', 'runtime-db.json');

function hasDatabaseEnv() {
  return Boolean(
    process.env.DATABASE_URL ||
      process.env.POSTGRES_URL ||
      process.env.POSTGRES_PRISMA_URL ||
      process.env.DATABASE_URL_UNPOOLED ||
      process.env.POSTGRES_URL_NON_POOLING,
  );
}

async function writeRuntime(value) {
  await writeFile(out, JSON.stringify(value, null, 2));
}

if (!process.env.VERCEL || hasDatabaseEnv()) {
  await writeRuntime({ url: '', claimUrl: '', expiresAt: '' });
  process.exit(0);
}

const response = await fetch('https://neon.new/api/v1/database', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ ref: 'boop-alpha' }),
});

if (!response.ok) {
  console.error('Could not create the shared alpha database.');
  await writeRuntime({ url: '', claimUrl: '', expiresAt: '' });
  process.exit(0);
}

const created = await response.json();
if (!created.connection_string) {
  console.error('Shared alpha database response did not include a connection.');
  await writeRuntime({ url: '', claimUrl: '', expiresAt: '' });
  process.exit(0);
}

await writeRuntime({
  url: created.connection_string,
  claimUrl: created.claim_url || '',
  expiresAt: created.expires_at || '',
});
console.log('Shared alpha database prepared.');
