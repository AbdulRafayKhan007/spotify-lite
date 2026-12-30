import { migrate } from '../src/db/migrate';
import { pool } from '../src/db/pool';
import { seedCatalog } from '../src/db/seed';

async function main(): Promise<void> {
  await migrate();
  const count = await seedCatalog();
  console.log(`Schema ready and ${count} catalogue tracks seeded.`);
}

main()
  .catch((error) => {
    console.error('Database setup failed:', error);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
