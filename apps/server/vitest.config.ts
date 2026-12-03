import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globalSetup: ['./test/mariadb.ts'],
    // Waiting for a fresh MariaDB container can take a while on a cold machine.
    hookTimeout: 120_000,
  },
});
