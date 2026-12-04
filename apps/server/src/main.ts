import { serve } from '@hono/node-server';
import { groupThousands } from '@thumbsy/core';
import { createApp } from './app';
import { connectDatabase } from './database';
import { migrateDatabase } from './migrate';
import { datesAround, scheduleSampleDailySets } from './sampleDailySets';
import { loadSampleQuestions } from './sampleQuestions';
import { drawDailySets } from './schedule';
import { readStatus } from './status';

const port = Number(process.env.PORT ?? 3000);
// Defaults to the local database started by compose.yaml.
const databaseUrl =
  process.env.DATABASE_URL ?? 'mysql://thumbsy:thumbsy@127.0.0.1:3307/thumbsy';

const { db } = connectDatabase(databaseUrl);

// Fail at start-up rather than on the first request if the database is unreachable.
const status = await readStatus(db);
console.log(
  `Connected to MariaDB ${status.databaseVersion}, up for ${groupThousands(status.databaseUptimeSeconds)} seconds`,
);

await migrateDatabase(db);
// Production only ever holds real questions, published by the maintainer (ticket 10).
if (process.env.NODE_ENV !== 'production') {
  await loadSampleQuestions(db);
  // Covers every time zone's today for weeks of local development.
  await scheduleSampleDailySets(db, datesAround(new Date(), 7, 60));
  console.log('Loaded the sample questions and scheduled sample Daily Sets');
}
// Publishing asks for a draw too; this one covers a publish whose draw failed.
const drawn = await drawDailySets(db, new Date());
console.log(`Drew ${drawn.length} Daily Sets from the unused questions`);

// Never committed: the maintainer sets it in the hosting environment.
const adminSecret = process.env.ADMIN_SECRET;

serve({ fetch: createApp({ db, adminSecret }).fetch, port }, (info) => {
  console.log(`Server listening on http://localhost:${info.port}`);
});
