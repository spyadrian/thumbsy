import {
  MariaDbContainer,
  type StartedMariaDbContainer,
} from '@testcontainers/mariadb';
import { sql } from 'drizzle-orm';
import type { TestProject } from 'vitest/node';
import { connectDatabase } from '../src/database';
import { migrateDatabase } from '../src/migrate';
import {
  scheduleDailySets,
  scheduleSampleDailySets,
} from '../src/sampleDailySets';
import { loadSampleQuestions } from '../src/sampleQuestions';

declare module 'vitest' {
  export interface ProvidedContext {
    databaseUrl: string;
    /** A database of its own, migrated and empty, for tests that need to know every question and Daily Set. */
    isolatedDatabaseUrl: string;
  }
}

/** Starts one throwaway MariaDB for the whole test run, migrated, loaded with the sample questions and their Daily Sets. */
export default async function setup(project: TestProject) {
  const container = await new MariaDbContainer('mariadb:11.8').start();
  const databaseUrl = container.getConnectionUri();
  const { db, close } = connectDatabase(databaseUrl);
  try {
    await migrateDatabase(db);
    await loadSampleQuestions(db);
    // The server tests run with their clock set around these dates.
    await scheduleSampleDailySets(db, ['2026-06-15']);
    await scheduleDailySets(
      db,
      ['2026-06-16'],
      [
        'tidewell-fountain-bathtubs',
        'lighthouse-steps',
        'quillon-ferry-passengers',
      ],
    );
  } finally {
    await close();
  }
  project.provide('databaseUrl', databaseUrl);
  project.provide(
    'isolatedDatabaseUrl',
    await createIsolatedDatabase(container, 'isolated'),
  );
  return async () => {
    await container.stop();
  };
}

/** Creates a second database in the container, migrated, that the test user owns. */
async function createIsolatedDatabase(
  container: StartedMariaDbContainer,
  name: string,
): Promise<string> {
  const root = connectDatabase(container.getConnectionUri(true));
  try {
    await root.db.execute(sql.raw(`CREATE DATABASE \`${name}\``));
    await root.db.execute(
      sql.raw(`GRANT ALL ON \`${name}\`.* TO '${container.getUsername()}'@'%'`),
    );
  } finally {
    await root.close();
  }
  const url = new URL(container.getConnectionUri());
  url.pathname = `/${name}`;
  const { db, close } = connectDatabase(url.toString());
  try {
    await migrateDatabase(db);
  } finally {
    await close();
  }
  return url.toString();
}
