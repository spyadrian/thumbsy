import { statusPath } from '@thumbsy/contract';
import { Hono } from 'hono';
import type { Database } from './database';
import { readStatus } from './status';

export interface AppDependencies {
  db: Database;
}

export function createApp({ db }: AppDependencies): Hono {
  const app = new Hono();
  app.get(statusPath, async (c) => c.json(await readStatus(db)));
  return app;
}
