import {
  adminError,
  dailySetPath,
  dailySetResponse,
  drawResponse,
  publishQuestionsPath,
  schedulePath,
  scheduleResponse,
  scheduledDailySet,
  swapError,
  swapPath,
  type QuestionFile,
  type SwapRequest,
} from '@thumbsy/contract';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { createApp } from './app';
import { connectDatabase } from './database';
import { dailySets, estimates, questions } from './schema';

// A database of this file only, so that every question and Daily Set in it is known.
const { db, close } = connectDatabase(inject('isolatedDatabaseUrl'));

afterAll(close);

beforeEach(async () => {
  await db.delete(estimates);
  await db.delete(dailySets);
  await db.delete(questions);
});

const adminSecret = 'test-admin-secret';
const asAdmin = { Authorization: `Bearer ${adminSecret}` };

/** The server at an instant, midday UTC by default, when the date is today everywhere but UTC+12 to UTC+14. */
function serverAt(instant: string) {
  const app = createApp({ db, now: () => new Date(instant), adminSecret });
  return {
    async publish(count: number) {
      const published = Array.from({ length: count }, (_, index) =>
        question(`q${String(nextQuestion + index).padStart(3, '0')}`),
      );
      nextQuestion += count;
      const response = await app.request(publishQuestionsPath, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...asAdmin },
        body: JSON.stringify({ questions: published }),
      });
      expect(response.status).toBe(200);
      return published.map((file) => file.id);
    },
    async draw() {
      const response = await app.request(schedulePath, {
        method: 'POST',
        headers: asAdmin,
      });
      expect(response.status).toBe(200);
      return drawResponse.parse(await response.json()).drawn;
    },
    async play(date: string) {
      const response = await app.request(dailySetPath(date, randomUUID()));
      expect(response.status).toBe(200);
      return dailySetResponse.parse(await response.json());
    },
    async schedule() {
      const response = await app.request(schedulePath, { headers: asAdmin });
      expect(response.status).toBe(200);
      return scheduleResponse.parse(await response.json());
    },
    swap(date: string, request: SwapRequest | Record<string, unknown>) {
      return app.request(swapPath(date), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...asAdmin },
        body: JSON.stringify(request),
      });
    },
  };
}

let nextQuestion = 1;

/** A valid question under an identifier. */
function question(id: string): QuestionFile {
  return {
    id,
    wording: `How many kettles boil in ${id} each day in 2025?`,
    frame: { place: `in ${id}`, period: 'each day in 2025' },
    unit: 'kettles',
    trueAnswer: 6000,
    sources: [{ title: 'Census (fictional)', url: 'https://example.org/a' }],
    breakdown: {
      factors: [
        { label: 'Homes', value: 3000, unit: 'homes', operation: 'multiply' },
        { label: 'Boils', value: 2, unit: 'boils', operation: 'multiply' },
      ],
    },
  };
}

describe(`POST ${schedulePath}`, () => {
  it('fills each date from the oldest one still today somewhere with three unused questions, as far as the stock allows', async () => {
    // At midday UTC, 2030-03-10 is still today in UTC−12 and 2030-03-11 has begun in UTC+14.
    const server = serverAt('2030-03-10T12:00:00.000Z');
    const published = await server.publish(10);

    const drawn = await server.draw();

    expect(drawn.map((dailySet) => dailySet.date)).toEqual([
      '2030-03-10',
      '2030-03-11',
      '2030-03-12',
    ]);
    const used = drawn.flatMap((dailySet) =>
      dailySet.questions.map((shown) => shown.id),
    );
    expect(new Set(used).size).toBe(9);
    expect(published).toEqual(expect.arrayContaining(used));
  });

  it('keeps the Daily Sets already scheduled and extends the schedule after them with questions published later', async () => {
    const server = serverAt('2030-03-10T12:00:00.000Z');
    await server.publish(6);
    const first = await server.draw();
    await server.publish(7);

    const second = await server.draw();

    expect(second.map((dailySet) => dailySet.date)).toEqual([
      '2030-03-12',
      '2030-03-13',
    ]);
    expect(await server.schedule()).toMatchObject({
      dailySets: [...first, ...second],
      unusedQuestions: 1,
    });
  });

  it('never schedules a question twice, even when two draws run at once', async () => {
    const server = serverAt('2030-03-10T12:00:00.000Z');
    await server.publish(30);

    const [one, other] = await Promise.all([server.draw(), server.draw()]);

    const used = [...one, ...other].flatMap((dailySet) =>
      dailySet.questions.map((shown) => shown.id),
    );
    expect(used).toHaveLength(30);
    expect(new Set(used).size).toBe(30);
  });
});

describe('a drawn Daily Set', () => {
  it('is the one Players receive on its date, in the order drawn', async () => {
    const server = serverAt('2030-03-10T12:00:00.000Z');
    await server.publish(3);
    const [drawn] = await server.draw();

    const played = await server.play('2030-03-10');

    expect(played.fromArchive).toBe(false);
    expect(played.questions.map((shown) => shown.id)).toEqual(
      drawn!.questions.map((shown) => shown.id),
    );
  });
});

describe(`GET ${schedulePath}`, () => {
  it('lists the Daily Sets from the oldest date still today somewhere, which of them can still change, and how many days the stock lasts', async () => {
    await serverAt('2030-03-10T12:00:00.000Z').publish(14);
    await serverAt('2030-03-10T12:00:00.000Z').draw();

    // A day later, 2030-03-10 is over everywhere and 2030-03-12 has begun in UTC+14.
    const schedule = await serverAt('2030-03-11T12:00:00.000Z').schedule();

    expect(
      schedule.dailySets.map(({ date, editable }) => ({ date, editable })),
    ).toEqual([
      { date: '2030-03-11', editable: false },
      { date: '2030-03-12', editable: false },
      { date: '2030-03-13', editable: true },
    ]);
    expect(schedule.dailySets[0]?.questions[0]?.wording).toMatch(
      /^How many kettles boil in q\d+/,
    );
    expect(schedule.daysScheduled).toBe(1);
    expect(schedule.unusedQuestions).toBe(2);
  });

  it('counts no day of stock when nothing is scheduled after the dates already begun', async () => {
    const server = serverAt('2030-03-10T12:00:00.000Z');
    await server.publish(5);
    await server.draw();

    expect(await server.schedule()).toMatchObject({
      daysScheduled: 0,
      unusedQuestions: 2,
    });
  });
});

describe('POST /api/admin/schedule/:date/swap', () => {
  // At midday UTC on 2030-03-10, 2030-03-12 is the first date not begun anywhere.
  const instant = '2030-03-10T12:00:00.000Z';
  const future = '2030-03-12';

  /** A schedule of three Daily Sets, 2030-03-10 to 2030-03-12, and some unused questions. */
  async function scheduled(unused: number) {
    const server = serverAt(instant);
    await server.publish(9);
    const drawn = await server.draw();
    const spare = unused > 0 ? await server.publish(unused) : [];
    return { server, drawn, spare };
  }

  it('swaps the question at a position of a future Daily Set for the unused question named, and puts the other back in stock', async () => {
    const { server, drawn, spare } = await scheduled(2);
    const before = drawn.find((dailySet) => dailySet.date === future)!;

    const response = await server.swap(future, {
      position: 2,
      questionId: spare[0]!,
    });

    expect(response.status).toBe(200);
    const after = scheduledDailySet.parse(await response.json());
    expect(after.questions.map((shown) => shown.id)).toEqual([
      before.questions[0]!.id,
      spare[0],
      before.questions[2]!.id,
    ]);
    const again = await server.swap(future, {
      position: 1,
      questionId: before.questions[1]!.id,
    });
    expect(again.status).toBe(200);
    expect((await server.schedule()).unusedQuestions).toBe(2);
  });

  it('draws the replacement at random among unused questions when none is named', async () => {
    const { server, spare } = await scheduled(1);

    const response = await server.swap(future, { position: 3 });

    expect(response.status).toBe(200);
    const after = scheduledDailySet.parse(await response.json());
    expect(after.questions[2]?.id).toBe(spare[0]);
  });

  it.each([
    ['2030-03-10', 'today in UTC−12'],
    ['2030-03-11', 'begun in UTC+14'],
  ])('refuses to change the Daily Set of %s, %s', async (date) => {
    const { server, spare } = await scheduled(1);

    const response = await server.swap(date, {
      position: 1,
      questionId: spare[0]!,
    });

    expect(response.status).toBe(409);
    expect(swapError.parse(await response.json())).toEqual({
      error: 'daily-set-started',
    });
  });

  it('refuses a question another Daily Set uses, or that does not exist', async () => {
    const { server, drawn } = await scheduled(1);
    const usedElsewhere = drawn[0]!.questions[0]!.id;

    for (const questionId of [usedElsewhere, 'no-such-question']) {
      const response = await server.swap(future, { position: 1, questionId });

      expect(response.status).toBe(409);
      expect(swapError.parse(await response.json())).toEqual({
        error: 'question-not-available',
      });
    }
  });

  it('refuses to draw a replacement when no question is unused', async () => {
    const { server } = await scheduled(0);

    const response = await server.swap(future, { position: 1 });

    expect(response.status).toBe(409);
    expect(swapError.parse(await response.json())).toEqual({
      error: 'no-unused-question',
    });
  });

  it('refuses a date without a Daily Set, an invalid date and an invalid position', async () => {
    const { server, spare } = await scheduled(1);
    const cases = [
      ['2030-04-01', { position: 1 }, 404, 'no-daily-set'],
      ['2030-02-30', { position: 1 }, 400, 'invalid-date'],
      [future, { position: 4, questionId: spare[0] }, 400, 'invalid-swap'],
    ] as const;

    for (const [date, request, status, error] of cases) {
      const response = await server.swap(date, request);

      expect(response.status).toBe(status);
      expect(swapError.parse(await response.json())).toEqual({ error });
    }
  });
});

describe('the schedule without the admin secret', () => {
  it('refuses to list, draw and swap', async () => {
    const app = createApp({ db, adminSecret });
    const responses = [
      await app.request(schedulePath),
      await app.request(schedulePath, { method: 'POST' }),
      await app.request(swapPath('2030-03-12'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ position: 1 }),
      }),
    ];

    for (const response of responses) {
      expect(response.status).toBe(401);
      expect(adminError.parse(await response.json())).toEqual({
        error: 'unauthorized',
      });
    }
  });
});
