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
const lighthouse = {
  id: 'lighthouse-steps',
  trueAnswer: 76_650,
  sourceUrl: 'https://example.org/pellmore-lighthouse/keepers-handbook',
  firstFactor: 'Steps from the door to the lamp room',
};
const date = '2026-06-15';

// From samples/questions/tidewell-fountain-bathtubs.json, in an informal
// unit, scheduled by test/mariadb.ts in the Daily Set of the next date.
const fountain = { id: 'tidewell-fountain-bathtubs', date: '2026-06-16' };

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
    expect(revealResponse.parse(await response.json())).toMatchObject({
      estimate: 153_300,
      trueAnswer: 76_650,
      missFactor: 2,
      direction: 'too high',
    });
  });

  it('reveals the Sources and the Breakdown with its Factors', async () => {
    const response = await sendEstimate(lighthouse.id, {
      playerId: randomUUID(),
      date,
      estimate: 50_000,
    });

    const reveal = revealResponse.parse(await response.json());
    expect(reveal.sources).toEqual([
      {
        title: expect.stringContaining('Pellmore') as unknown,
        url: lighthouse.sourceUrl,
      },
    ]);
    expect(reveal.breakdown.factors).toEqual([
      {
        label: lighthouse.firstFactor,
        value: 105,
        unit: 'steps',
        operation: 'multiply',
      },
      expect.objectContaining({ value: 2, operation: 'multiply' }),
      expect.objectContaining({ value: 365, operation: 'multiply' }),
    ]);
    expect(reveal.breakdown.dimension).toBeUndefined();
  });

  it("reveals the dimension of an informal unit's object in the Breakdown", async () => {
    const response = await sendEstimate(fountain.id, {
      playerId: randomUUID(),
      date: fountain.date,
      estimate: 1_000,
    });

    const reveal = revealResponse.parse(await response.json());
    expect(reveal.breakdown.dimension).toBe(
      'A Brimwater bathtub holds 180 litres.',
    );
    expect(reveal.breakdown.factors).toContainEqual(
      expect.objectContaining({ value: 180, operation: 'divide' }),
    );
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
    const refusal: unknown = await second.json();
    expect(estimateError.parse(refusal)).toEqual({
      error: 'already-estimated',
    });
    expect(JSON.stringify(refusal)).not.toContain(lighthouse.sourceUrl);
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

  it('refuses an Estimate for a question that does not exist', async () => {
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

  it('refuses an Estimate for a question that is not in the Daily Set of the date', async () => {
    const response = await sendEstimate(fountain.id, {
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
