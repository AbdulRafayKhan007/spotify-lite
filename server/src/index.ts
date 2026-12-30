import { createApp } from './app';
import { config } from './config';
import { migrate } from './db/migrate';
import { pool } from './db/pool';
import { seedCatalog } from './db/seed';

async function start(): Promise<void> {
  // Safe to run on every start: tables use IF NOT EXISTS and the seed upserts.
  await migrate();
  const count = await seedCatalog();
  if (config.nodeEnv !== 'test') {
    console.log(`Catalogue ready (${count} tracks).`);
  }

  const app = createApp();
  const server = app.listen(config.port, '0.0.0.0', () => {
    console.log(`Spotify Lite API listening on http://localhost:${config.port}`);
  });

  function shutdown(signal: string): void {
    console.log(`\n${signal} received, closing server...`);
    server.close(() => {
      pool
        .end()
        .catch(() => undefined)
        .finally(() => process.exit(0));
    });
    setTimeout(() => process.exit(1), 5000).unref();
  }

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

start().catch((error) => {
  console.error('Failed to start the API:', error);
  process.exit(1);
});
