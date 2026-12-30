/**
 * Starts a local PostgreSQL server using embedded-postgres.
 * Data is kept in server/.data/postgres between runs.
 *
 * Use your own PostgreSQL instead by setting DATABASE_URL and skipping this script.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import EmbeddedPostgres from 'embedded-postgres';
import pg from 'pg';

const { Client } = pg;
const serverRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = path.join(serverRoot, '.data', 'postgres');
const port = Number(process.env.EMBEDDED_PG_PORT ?? 55432);
const databaseName = process.env.EMBEDDED_PG_DATABASE ?? 'spotify_lite';

const embedded = new EmbeddedPostgres({
  databaseDir: dataDir,
  port,
  user: 'postgres',
  password: 'postgres',
  persistent: true,
  autoRehydrateSymlinks: true,
  onLog: (message: string) => {
    if (process.env.DEBUG_PG) console.log(`[postgres] ${message}`);
  },
  onError: (error: unknown) => console.error('[postgres]', error),
});

async function ensureDatabase(): Promise<void> {
  const client = new Client({
    host: '127.0.0.1',
    port,
    user: 'postgres',
    password: 'postgres',
    database: 'postgres',
  });
  await client.connect();
  try {
    const exists = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [databaseName]);
    if ((exists.rowCount ?? 0) === 0) {
      await client.query(`CREATE DATABASE ${databaseName}`);
      console.log(`[db] Created database ${databaseName}`);
    }
  } finally {
    await client.end();
  }
}

async function main(): Promise<void> {
  if (!fs.existsSync(path.join(dataDir, 'PG_VERSION'))) {
    console.log('[db] Initialising local PostgreSQL data directory...');
    fs.mkdirSync(path.dirname(dataDir), { recursive: true });
    await embedded.initialise();
  }
  await embedded.start();
  await ensureDatabase();
  console.log(`[db] PostgreSQL ready on 127.0.0.1:${port}/${databaseName}`);
  console.log('[db] Press Ctrl+C to stop.');

  let stopping = false;
  const stop = async (): Promise<void> => {
    if (stopping) return;
    stopping = true;
    console.log('\n[db] Stopping PostgreSQL...');
    try {
      await embedded.stop();
    } catch (error) {
      console.error('[db] Stop error:', error);
    }
    process.exit(0);
  };
  process.on('SIGINT', () => void stop());
  process.on('SIGTERM', () => void stop());
}

main().catch((error) => {
  console.error('[db] Failed to start PostgreSQL:', error);
  process.exit(1);
});
