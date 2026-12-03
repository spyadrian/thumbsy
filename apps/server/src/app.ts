import { dailySetRoute, estimateRoute, statusPath } from '@thumbsy/contract';
import { Hono } from 'hono';
import { readDailySet } from './dailySet';
import type { Database } from './database';
import { recordEstimate } from './estimate';
import { readStatus } from './status';

export interface AppDependencies {
  db: Database;
  /** The current instant; tests inject one to check the date rule. */
  now?: () => Date;
}

export function createApp({
  db,
  now = () => new Date(),
}: AppDependencies): Hono {
  const app = new Hono();
  app.get(statusPath, async (c) => c.json(await readStatus(db)));

  app.get(dailySetRoute, async (c) => {
    const outcome = await readDailySet(
      db,
      now(),
      c.req.param('date'),
      c.req.query(),
    );
    return outcome.ok
      ? c.json(outcome.dailySet)
      : c.json(outcome.error, outcome.status);
  });

  app.post(estimateRoute, async (c) => {
    const body: unknown = await c.req.json().catch(() => undefined);
    const outcome = await recordEstimate(
      db,
      now(),
      c.req.param('questionId'),
      body,
    );
    return outcome.ok
      ? c.json(outcome.reveal, 201)
      : c.json(outcome.error, outcome.status);
  });

  return app;
}
