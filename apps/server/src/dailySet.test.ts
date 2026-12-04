import {
  dailySetError,
  dailySetPath,
  dailySetResponse,
  dailySetRoute,
  estimatePath,
} from '@thumbsy/contract';
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, inject, it } from 'vitest';
import { createApp } from './app';
import { connectDatabase } from './database';

const { db, close } = connectDatabase(inject('databaseUrl'));

afterAll(close);

/** The server as it runs at this instant. */
function appAt(instant: string) {
  return createApp({ db, now: () => new Date(instant) });
}

// The test database schedules the sample questions, in this order, for the
// dates of test/mariadb.ts.
const sampleSet = {
  date: '2026-06-15',
  questions: [
    {
      id: 'lighthouse-steps',
      trueAnswer: 76_650,
      sourceUrl: 'https://example.org/pellmore-lighthouse/keepers-handbook',
      firstFactor: 'Steps from the door to the lamp room',
    },
    {
      id: 'marrowdale-buttons',
      trueAnswer: 1_260_000,
      sourceUrl:
        'https://example.org/marrowdale-uniform-works/annual-report-2025',
      firstFactor: 'Uniforms sewn in a working day',
    },
    {
      id: 'quillon-ferry-passengers',
      trueAnswer: 438_000,
      sourceUrl: 'https://example.org/quillon-ferry/timetable-2025',
      firstFactor: 'Crossings a day',
    },
  ],
};
const middayUtc = '2026-06-15T12:00:00.000Z';

async function readDailySet(
  instant: string,
  date: string,
  playerId: string = randomUUID(),
) {
  const response = await appAt(instant).request(dailySetPath(date, playerId));
  const body: unknown = await response.json();
  return { status: response.status, body };
}

async function sendEstimate(
  instant: string,
  body: { playerId: string; date: string; estimate: number },
  questionId: string,
) {
  return appAt(instant).request(estimatePath(questionId), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe(`GET ${dailySetRoute}`, () => {
  it('serves the three questions of the date in order, without their True Answer, Source or Breakdown', async () => {
    const { status, body } = await readDailySet(middayUtc, sampleSet.date);

    expect(status).toBe(200);
    const dailySet = dailySetResponse.parse(body);
    expect(dailySet.date).toBe(sampleSet.date);
    expect(dailySet.fromArchive).toBe(false);
    expect(dailySet.questions.map((question) => question.id)).toEqual(
      sampleSet.questions.map((question) => question.id),
    );
    expect(dailySet.questions[0]).toEqual({
      id: 'lighthouse-steps',
      wording: expect.stringContaining('lighthouse') as unknown,
      unit: 'steps',
    });
    const text = JSON.stringify(body);
    for (const question of sampleSet.questions) {
      expect(text).not.toContain(String(question.trueAnswer));
      expect(text).not.toContain(question.sourceUrl);
      expect(text).not.toContain(question.firstFactor);
    }
  });

  it('serves the date from midnight in UTC+14, the earliest time zone', async () => {
    const { status } = await readDailySet(
      '2026-06-14T10:00:00.000Z',
      sampleSet.date,
    );
    expect(status).toBe(200);
  });

  it('serves the date until midnight in UTC−12, the latest time zone', async () => {
    const { status } = await readDailySet(
      '2026-06-16T11:59:59.999Z',
      sampleSet.date,
    );
    expect(status).toBe(200);
  });

  it.each([
    ['before it starts in UTC+14', '2026-06-14T09:59:59.999Z'],
    ['once it has ended in UTC−12', '2026-06-16T12:00:00.000Z'],
    ['two days ahead', '2026-06-13T12:00:00.000Z'],
  ])(
    'refuses the date %s, when it is today nowhere on Earth',
    async (_when, instant) => {
      const { status, body } = await readDailySet(instant, sampleSet.date);

      expect(status).toBe(404);
      expect(dailySetError.parse(body)).toEqual({ error: 'not-today' });
    },
  );

  it('answers that no Daily Set exists for a date nothing is scheduled on', async () => {
    const { status, body } = await readDailySet(
      '2030-01-01T12:00:00.000Z',
      '2030-01-01',
    );

    expect(status).toBe(404);
    expect(dailySetError.parse(body)).toEqual({ error: 'no-daily-set' });
  });

  it.each(['2026-02-30', '15-06-2026', 'today'])(
    'refuses %j, which is not a calendar date',
    async (date) => {
      const { status, body } = await readDailySet(middayUtc, date);

      expect(status).toBe(400);
      expect(dailySetError.parse(body)).toEqual({ error: 'invalid-date' });
    },
  );

  it('refuses a request without an anonymous Player identifier', async () => {
    const response = await appAt(middayUtc).request(
      dailySetRoute.replace(':date', sampleSet.date),
    );

    expect(response.status).toBe(400);
    expect(dailySetError.parse(await response.json())).toEqual({
      error: 'invalid-player',
    });
  });

  it("restores the Player's answered questions with their reveal", async () => {
    const playerId = randomUUID();
    const first = await sendEstimate(
      middayUtc,
      { playerId, date: sampleSet.date, estimate: 153_300 },
      'lighthouse-steps',
    );
    expect(first.status).toBe(201);

    const { body } = await readDailySet(middayUtc, sampleSet.date, playerId);

    const [answered, second, third] = dailySetResponse.parse(body).questions;
    expect(answered?.reveal).toMatchObject({
      estimate: 153_300,
      trueAnswer: 76_650,
      missFactor: 2,
      direction: 'too high',
      sources: [{ url: sampleSet.questions[0]?.sourceUrl }],
      breakdown: {
        factors: expect.arrayContaining([
          expect.objectContaining({ value: 105 }),
        ]) as unknown,
      },
    });
    expect(second?.reveal).toBeUndefined();
    expect(third?.reveal).toBeUndefined();
    const text = JSON.stringify(body);
    for (const unanswered of sampleSet.questions.slice(1)) {
      expect(text).not.toContain(String(unanswered.trueAnswer));
      expect(text).not.toContain(unanswered.sourceUrl);
      expect(text).not.toContain(unanswered.firstFactor);
    }
  });

  it('serves each date its own Daily Set', async () => {
    const { body } = await readDailySet(middayUtc, '2026-06-16');

    expect(
      dailySetResponse.parse(body).questions.map((question) => question.id),
    ).toEqual([
      'tidewell-fountain-bathtubs',
      'lighthouse-steps',
      'quillon-ferry-passengers',
    ]);
  });

  it("does not show another Player's Estimates", async () => {
    const playerId = randomUUID();
    await sendEstimate(
      middayUtc,
      { playerId, date: sampleSet.date, estimate: 1_000 },
      'lighthouse-steps',
    );

    const { body } = await readDailySet(middayUtc, sampleSet.date);

    expect(dailySetResponse.parse(body).questions.every((q) => !q.reveal)).toBe(
      true,
    );
  });

  it("does not carry an Estimate over to the next date's Daily Set", async () => {
    const playerId = randomUUID();
    await sendEstimate(
      middayUtc,
      { playerId, date: sampleSet.date, estimate: 1_000 },
      'lighthouse-steps',
    );

    const { body } = await readDailySet(middayUtc, '2026-06-16', playerId);

    expect(dailySetResponse.parse(body).questions.every((q) => !q.reveal)).toBe(
      true,
    );
  });
});
