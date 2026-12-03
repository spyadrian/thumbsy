import {
  adminError,
  audienceFiguresPath,
  audienceFiguresResponse,
  estimatePath,
} from '@thumbsy/contract';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { createApp } from './app';
import { connectDatabase } from './database';
import { scheduleDailySets } from './sampleDailySets';

const { db, close } = connectDatabase(inject('databaseUrl'));

afterAll(close);

const adminSecret = 'test-admin-secret';
const asAdmin = { Authorization: `Bearer ${adminSecret}` };

// Dates no other test plays, so that their figures are known exactly.
const [first, second, third] = ['2026-09-01', '2026-09-02', '2026-09-03'];
const questionIds = [
  'lighthouse-steps',
  'marrowdale-buttons',
  'quillon-ferry-passengers',
] as const;

/** The server at midday UTC on a date, when that date is today somewhere. */
function appOn(date: string) {
  return createApp({
    db,
    now: () => new Date(`${date}T12:00:00.000Z`),
    adminSecret,
  });
}

/** Sends a Player's Estimates for the first `count` questions of a date's Daily Set. */
async function play(playerId: string, date: string, count: number) {
  for (const questionId of questionIds.slice(0, count)) {
    const response = await appOn(date).request(estimatePath(questionId), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ playerId, date, estimate: 1000 }),
    });
    expect(response.status).toBe(201);
  }
}

function readFigures(headers: Record<string, string> = {}) {
  return appOn(third).request(audienceFiguresPath, { headers });
}

beforeAll(async () => {
  await scheduleDailySets(db, [first, second, third], questionIds);
  const [ada, bea, cyd, dov, eli, fen] = Array.from({ length: 6 }, () =>
    randomUUID(),
  );
  // Ada completes the first date and comes back for one question.
  await play(ada!, first, 3);
  await play(ada!, second, 1);
  // Bea plays every date, completing only the second.
  await play(bea!, first, 1);
  await play(bea!, second, 3);
  await play(bea!, third, 1);
  // Cyd stops after two questions and never comes back.
  await play(cyd!, first, 2);
  // Dov arrives on the second date only.
  await play(dov!, second, 3);
  // Eli arrives on the third date only.
  await play(eli!, third, 3);
  // Fen skips the second date, so does not count as coming back.
  await play(fen!, first, 1);
  await play(fen!, third, 1);
});

describe(`GET ${audienceFiguresPath}`, () => {
  it('counts, per date, the Players who sent an Estimate, completed the Daily Set and came back the next date', async () => {
    const response = await readFigures(asAdmin);

    expect(response.status).toBe(200);
    const { dates } = audienceFiguresResponse.parse(await response.json());
    const ours = dates.filter((figures) =>
      [first, second, third].includes(figures.date),
    );
    expect(ours).toEqual([
      {
        date: first,
        playersWithAnEstimate: 4,
        playersWhoCompleted: 1,
        playersWhoCameBack: 2,
      },
      {
        date: second,
        playersWithAnEstimate: 3,
        playersWhoCompleted: 2,
        playersWhoCameBack: 1,
      },
      {
        date: third,
        playersWithAnEstimate: 3,
        playersWhoCompleted: 1,
        playersWhoCameBack: 0,
      },
    ]);
  });

  it('lists only dates with Estimates, oldest first', async () => {
    const response = await readFigures(asAdmin);

    const { dates } = audienceFiguresResponse.parse(await response.json());
    const order = dates.map((figures) => figures.date);
    expect(order).toEqual([...order].sort());
    expect(dates.every((figures) => figures.playersWithAnEstimate > 0)).toBe(
      true,
    );
  });

  it('refuses a request without the admin secret', async () => {
    const response = await readFigures();

    expect(response.status).toBe(401);
    expect(adminError.parse(await response.json())).toEqual({
      error: 'unauthorized',
    });
  });

  it('refuses a request with a wrong admin secret', async () => {
    for (const authorization of [
      'Bearer not-the-secret',
      `Bearer ${adminSecret}x`,
      adminSecret,
      `Basic ${adminSecret}`,
    ]) {
      const response = await readFigures({ Authorization: authorization });
      expect(response.status).toBe(401);
    }
  });

  it('refuses every request when the server has no admin secret', async () => {
    const withoutSecret = createApp({ db });

    for (const authorization of ['Bearer ', 'Bearer undefined']) {
      const response = await withoutSecret.request(audienceFiguresPath, {
        headers: { Authorization: authorization },
      });
      expect(response.status).toBe(401);
    }
  });
});
