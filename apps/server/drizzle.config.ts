import { defineConfig } from 'drizzle-kit';

// Generates SQL migrations from src/schema.ts: npm run db:generate -w @thumbsy/server
export default defineConfig({
  dialect: 'mysql',
  schema: './src/schema.ts',
  out: './migrations',
});
