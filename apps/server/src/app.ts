import {
  audienceFiguresPath,
  dailySetRoute,
  estimateRoute,
  publishQuestionsPath,
  statusPath,
} from '@thumbsy/contract';
import { Hono } from 'hono';
import { adminAuth } from './adminAuth';
import { readAudienceFigures } from './audienceFigures';
import { readDailySet } from './dailySet';
import type { Database } from './database';
import { recordEstimate } from './estimate';
import { receivePublishedQuestions } from './publishQuestions';
import { readStatus } from './status';

export interface AppDependencies {
  db: Database;
  /** The current instant; tests inject one to check the date rule. */
  now?: () => Date;
  /** Guards the maintainer operations under /api/admin; without one they refuse every request. */
  adminSecret?: string;
}

export function createApp({
  db,
  now = () => new Date(),
  adminSecret,
}: AppDependencies): Hono {
  const app = new Hono();
  app.use('/api/admin/*', adminAuth(adminSecret));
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

  app.post(publishQuestionsPath, async (c) => {
    const body: unknown = await c.req.json().catch(() => undefined);
    const outcome = await receivePublishedQuestions(db, body);
    return outcome.ok
      ? c.json(outcome.published)
      : c.json(outcome.error, outcome.status);
  });

  app.get(audienceFiguresPath, async (c) =>
    c.json(await readAudienceFigures(db)),
  );

  return app;
}
