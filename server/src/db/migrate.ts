import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config';
import { pool } from './pool';

export async function migrate(): Promise<void> {
  const schemaPath = path.join(config.serverRoot, 'sql', 'schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf8');
  await pool.query(sql);
}

if (require.main === module) {
  migrate()
    .then(() => console.log('Database schema is up to date.'))
    .catch((error) => {
      console.error('Migration failed:', error);
      process.exitCode = 1;
    })
    .finally(() => pool.end());
}
