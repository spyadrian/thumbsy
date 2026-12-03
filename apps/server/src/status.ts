import { statusResponse, type StatusResponse } from '@thumbsy/contract';
import { sql } from 'drizzle-orm';
import type { Database } from './database';

interface StatusRow {
  version: string;
  uptime: string;
}

export async function readStatus(db: Database): Promise<StatusResponse> {
  const [rows] = (await db.execute(sql`
    SELECT VERSION() AS version, VARIABLE_VALUE AS uptime
    FROM information_schema.GLOBAL_STATUS
    WHERE VARIABLE_NAME = 'UPTIME'
  `)) as unknown as [StatusRow[]];
  const row = rows[0];
  if (!row) {
    throw new Error('MariaDB did not report its uptime');
  }
  return statusResponse.parse({
    databaseVersion: row.version,
    databaseUptimeSeconds: Number(row.uptime),
  });
}
