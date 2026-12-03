import { MariaDbContainer } from '@testcontainers/mariadb';
import type { TestProject } from 'vitest/node';

declare module 'vitest' {
  export interface ProvidedContext {
    databaseUrl: string;
  }
}

/** Starts one throwaway MariaDB for the whole test run. */
export default async function setup(project: TestProject) {
  const container = await new MariaDbContainer('mariadb:11.8').start();
  project.provide('databaseUrl', container.getConnectionUri());
  return async () => {
    await container.stop();
  };
}
