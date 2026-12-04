import { MariaDbContainer } from '@testcontainers/mariadb';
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
  return async () => {
    await container.stop();
  };
}
