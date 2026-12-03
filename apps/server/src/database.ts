import { drizzle, type MySql2Database } from 'drizzle-orm/mysql2';
import { createPool } from 'mysql2/promise';

export type Database = MySql2Database;

export interface DatabaseConnection {
  db: Database;
  close: () => Promise<void>;
}

export function connectDatabase(url: string): DatabaseConnection {
  const pool = createPool({ uri: url });
  return { db: drizzle({ client: pool }), close: () => pool.end() };
}
