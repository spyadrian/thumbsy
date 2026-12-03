import { estimateError, estimatePath, revealResponse } from '@thumbsy/contract';
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, inject, it } from 'vitest';
import { createApp } from './app';
import { connectDatabase } from './database';

const { db, close } = connectDatabase(inject('databaseUrl'));
const app = createApp({
  db,
  now: () => new Date('2026-06-15T12:00:00.000Z'),
});

afterAll(close);

// From samples/questions/lighthouse-steps.json, the first question of the
// sample Daily Set that test/mariadb.ts schedules on this date.
const lighthouse = { id: 'lighthouse-steps', trueAnswer: 76_650 };
const date = '2026-06-15';

function sendEstimate(
  questionId: string,
  body: unknown,
): Promise<Response> | Response {
  return app.request(estimatePath(questionId), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('POST an Estimate', () => {
  it('reveals the Miss Factor, its direction and the True Answer', async () => {
    const response = await sendEstimate(lighthouse.id, {
      playerId: randomUUID(),
      date,
      estimate: 153_300,
    });

    expect(response.status).toBe(201);
    expect(revealResponse.parse(await response.json())).toEqual({
      estimate: 153_300,
      trueAnswer: 76_650,
      missFactor: 2,
      direction: 'too high',
    });
  });

  it('reveals an exact Estimate as 1×', async () => {
    const response = await sendEstimate(lighthouse.id, {
      playerId: randomUUID(),
      date,
      estimate: 76_650,
    });

    expect(revealResponse.parse(await response.json())).toMatchObject({
      missFactor: 1,
      direction: 'exact',
    });
  });

  it('refuses a second Estimate from the same Player for the same question', async () => {
    const playerId = randomUUID();
    const first = await sendEstimate(lighthouse.id, {
      playerId,
      date,
      estimate: 7_665,
    });
    expect(first.status).toBe(201);

    const second = await sendEstimate(lighthouse.id, {
      playerId,
      date,
      estimate: 76_650,
    });

    expect(second.status).toBe(409);
    expect(estimateError.parse(await second.json())).toEqual({
      error: 'already-estimated',
    });
  });

  it("accepts the same Player's Estimate for the same question in another date's Daily Set", async () => {
    const playerId = randomUUID();
    for (const day of ['2026-06-15', '2026-06-16']) {
      const response = await sendEstimate(lighthouse.id, {
        playerId,
        date: day,
        estimate: 1_000,
      });
      expect(response.status).toBe(201);
    }
  });

  it('accepts Estimates from different Players for the same question', async () => {
    for (const estimate of [100, 200]) {
      const response = await sendEstimate(lighthouse.id, {
        playerId: randomUUID(),
        date,
        estimate,
      });
      expect(response.status).toBe(201);
    }
  });

  it.each([0, -3, 1.5, '1000', null, 2 ** 53])(
    'refuses an Estimate of %j, which is not an integer of at least 1',
    async (estimate) => {
      const response = await sendEstimate(lighthouse.id, {
        playerId: randomUUID(),
        date,
        estimate,
      });

      expect(response.status).toBe(400);
      expect(estimateError.parse(await response.json())).toEqual({
        error: 'invalid-estimate',
      });
    },
  );

  it('refuses an Estimate without an anonymous Player identifier', async () => {
    const response = await sendEstimate(lighthouse.id, {
      playerId: 'not-an-identifier',
      date,
      estimate: 100,
    });

    expect(response.status).toBe(400);
    expect(estimateError.parse(await response.json())).toEqual({
      error: 'invalid-player',
    });
  });

  it.each([undefined, '2026-02-30', 'today'])(
    'refuses an Estimate whose Daily Set date is %j, not a calendar date',
    async (badDate) => {
      const response = await sendEstimate(lighthouse.id, {
        playerId: randomUUID(),
        date: badDate,
        estimate: 100,
      });

      expect(response.status).toBe(400);
      expect(estimateError.parse(await response.json())).toEqual({
        error: 'invalid-date',
      });
    },
  );

  it('refuses an Estimate for a Daily Set whose date is today nowhere on Earth', async () => {
    const response = await sendEstimate(lighthouse.id, {
      playerId: randomUUID(),
      date: '2026-06-14',
      estimate: 100,
    });

    expect(response.status).toBe(409);
    expect(estimateError.parse(await response.json())).toEqual({
      error: 'not-today',
    });
  });

  it('refuses a body that is not JSON', async () => {
    const response = await app.request(estimatePath(lighthouse.id), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: 'estimate=100',
    });

    expect(response.status).toBe(400);
  });

  it('refuses an Estimate for a question that is not in the Daily Set', async () => {
    const response = await sendEstimate('no-such-question', {
      playerId: randomUUID(),
      date,
      estimate: 100,
    });

    expect(response.status).toBe(404);
    expect(estimateError.parse(await response.json())).toEqual({
      error: 'unknown-question',
    });
  });
});
