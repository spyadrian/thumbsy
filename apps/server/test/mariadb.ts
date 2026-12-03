import { MariaDbContainer } from '@testcontainers/mariadb';
import type { TestProject } from 'vitest/node';
import { connectDatabase } from '../src/database';
import { migrateDatabase } from '../src/migrate';
import { loadSampleQuestions } from '../src/sampleQuestions';

declare module 'vitest' {
  export interface ProvidedContext {
    databaseUrl: string;
  }
}

/** Starts one throwaway MariaDB for the whole test run, migrated and loaded with the sample questions. */
export default async function setup(project: TestProject) {
  const container = await new MariaDbContainer('mariadb:11.8').start();
  const databaseUrl = container.getConnectionUri();
  const { db, close } = connectDatabase(databaseUrl);
  try {
    await migrateDatabase(db);
    await loadSampleQuestions(db);
  } finally {
    await close();
  }
  project.provide('databaseUrl', databaseUrl);
  return async () => {
    await container.stop();
  };
}
