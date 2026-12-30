import { Pool, type PoolClient } from 'pg';
import { config } from '../config';

// Neon (and most managed Postgres) require TLS. Turn it on when the URL asks
// for it or when running in production, so local dev keeps using plain TCP.
function sslOption(): { rejectUnauthorized: boolean } | undefined {
  const url = config.databaseUrl;
  if (/sslmode=require/i.test(url)) return { rejectUnauthorized: false };
  if (config.nodeEnv === 'production') return { rejectUnauthorized: false };
  return undefined;
}

export const pool = new Pool({
  connectionString: config.databaseUrl,
  max: 10,
  idleTimeoutMillis: 10_000,
  ssl: sslOption(),
});

pool.on('error', (error) => {
  console.error('Unexpected PostgreSQL pool error:', error.message);
});

/** Run a function inside a transaction and release the client afterwards. */
export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}
