/**
 * Runs the Jest + Supertest suite against a throw-away embedded PostgreSQL
 * database on port 55433. Nothing in your development database is touched.
 *
 * Extra arguments are passed to Jest, for example: npm test -- auth
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import EmbeddedPostgres from 'embedded-postgres';
import pg from 'pg';

const { Client } = pg;
const serverRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.env.TEST_PG_PORT ?? 55433);
const dataDir = path.join(serverRoot, '.data', 'test-postgres');
const databaseName = 'spotify_lite_test';
const databaseUrl = `postgres://postgres:postgres@127.0.0.1:${port}/${databaseName}`;

const testEnv: NodeJS.ProcessEnv = {
  ...process.env,
  NODE_ENV: 'test',
  DATABASE_URL: databaseUrl,
  JWT_SECRET: 'test-only-jwt-secret-0123456789',
  BCRYPT_ROUNDS: '4',
};

function binary(name: string): string {
  const file = process.platform === 'win32' ? `${name}.cmd` : name;
  return path.join(serverRoot, 'node_modules', '.bin', file);
}

function run(command: string, args: string[]): Promise<number> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: serverRoot,
      env: testEnv,
      stdio: 'inherit',
      shell: process.platform === 'win32',
    });
    child.on('error', reject);
    child.on('exit', (code, signal) => {
      if (signal) reject(new Error(`${command} stopped with signal ${signal}`));
      else resolve(code ?? 1);
    });
  });
}

async function main(): Promise<void> {
  fs.rmSync(dataDir, { recursive: true, force: true });
  const embedded = new EmbeddedPostgres({
    databaseDir: dataDir,
    port,
    user: 'postgres',
    password: 'postgres',
    persistent: false,
    autoRehydrateSymlinks: true,
    onLog: () => undefined,
    onError: (error: unknown) => console.error('[test-db]', error),
  });

  let exitCode = 1;
  try {
    await embedded.initialise();
    await embedded.start();

    const admin = new Client({
      host: '127.0.0.1',
      port,
      user: 'postgres',
      password: 'postgres',
      database: 'postgres',
    });
    await admin.connect();
    await admin.query(`CREATE DATABASE ${databaseName}`);
    await admin.end();

    const setupCode = await run(binary('tsx'), ['scripts/db-setup.ts']);
    if (setupCode !== 0) throw new Error('Test database setup failed.');

    exitCode = await run(binary('jest'), ['--runInBand', ...process.argv.slice(2)]);
  } finally {
    await embedded.stop().catch(() => undefined);
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
  process.exitCode = exitCode;
}

main().catch((error) => {
  console.error('Test run failed:', error);
  process.exitCode = 1;
});
