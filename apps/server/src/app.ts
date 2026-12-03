import {
  currentQuestionPath,
  estimateRoute,
  statusPath,
} from '@thumbsy/contract';
import { Hono } from 'hono';
import type { Database } from './database';
import { recordEstimate } from './estimate';
import { readCurrentQuestion } from './question';
import { readStatus } from './status';

export interface AppDependencies {
  db: Database;
}

export function createApp({ db }: AppDependencies): Hono {
  const app = new Hono();
  app.get(statusPath, async (c) => c.json(await readStatus(db)));

  app.get(currentQuestionPath, async (c) => {
    const question = await readCurrentQuestion(db);
    return question ? c.json(question) : c.notFound();
  });

  app.post(estimateRoute, async (c) => {
    const body: unknown = await c.req.json().catch(() => undefined);
    const outcome = await recordEstimate(db, c.req.param('questionId'), body);
    return outcome.ok
      ? c.json(outcome.reveal, 201)
      : c.json(outcome.error, outcome.status);
  });

  return app;
}
