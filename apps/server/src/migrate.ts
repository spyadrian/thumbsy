import { migrate } from 'drizzle-orm/mysql2/migrator';
import { fileURLToPath } from 'node:url';
import type { Database } from './database';

const migrationsFolder = fileURLToPath(
  new URL('../migrations', import.meta.url),
);

/** Brings the database schema up to date with the committed migrations. */
export async function migrateDatabase(db: Database): Promise<void> {
  await migrate(db, { migrationsFolder });
}
