import {
  distributionError,
  distributionPath,
  distributionResponse,
  distributionRoute,
  estimatePath,
} from '@thumbsy/contract';
import { distributionBands } from '@thumbsy/core';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { createApp } from './app';
import { connectDatabase } from './database';
import { createDistributionCache } from './distributionCache';
import { scheduleDailySets } from './sampleDailySets';

const { db, close } = connectDatabase(inject('databaseUrl'));

afterAll(close);

// Dates of this file only, so that no other test adds Estimates to them.
const dates = {
  belowThreshold: '2026-10-11',
  drawn: '2026-10-12',
  rerun: '2026-10-13',
  cached: '2026-10-14',
  corrected: '2026-10-15',
};

beforeAll(async () => {
  await scheduleDailySets(db, Object.values(dates), [
    'lighthouse-steps',
    'marrowdale-buttons',
    'quillon-ferry-passengers',
  ]);
});

const question = 'lighthouse-steps';
const trueAnswer = 76_650;

/** A server whose clock can be moved on, starting at midday UTC of a date. */
function serverOn(
  date: string,
  cache = createDistributionCache({ ttlMs: 2 * 60_000 }),
) {
  let instant = new Date(`${date}T12:00:00.000Z`);
  const app = createApp({
    db,
    now: () => instant,
    distributionCache: cache,
  });
  return {
    cache,
    wait(minutes: number) {
      instant = new Date(instant.getTime() + minutes * 60_000);
    },
    async estimate(estimate: number, playerId: string = randomUUID()) {
      const response = await app.request(estimatePath(question), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerId, date, estimate }),
      });
      expect(response.status).toBe(201);
      return playerId;
    },
    async distribution(playerId: string) {
      const response = await app.request(
        distributionPath(date, question, playerId),
      );
      const body: unknown = await response.json();
      return { status: response.status, body };
    },
  };
}

async function estimateMany(
  server: ReturnType<typeof serverOn>,
  count: number,
  estimate: number,
) {
  for (let index = 0; index < count; index += 1) {
    await server.estimate(estimate);
  }
}

function bandIndex(label: string): number {
  return distributionBands.findIndex((band) => band.label === label);
}

describe(`GET ${distributionRoute}`, () => {
  it('replaces the bars with an Estimate count below 20 Estimates', async () => {
    const server = serverOn(dates.belowThreshold);
    await estimateMany(server, 18, trueAnswer);
    const player = await server.estimate(trueAnswer);

    const { status, body } = await server.distribution(player);

    expect(status).toBe(200);
    expect(distributionResponse.parse(body)).toEqual({
      state: 'too-few',
      estimateCount: 19,
    });
  });

  it('draws the bars from 20 Estimates, with the Player placed among them', async () => {
    const server = serverOn(dates.drawn);
    // 10 within 2×, 6 about 10× too high, 3 about 100× too low, then the Player
    // 3× too high.
    await estimateMany(server, 10, trueAnswer);
    await estimateMany(server, 6, 766_500);
    await estimateMany(server, 3, 766);
    const player = await server.estimate(229_950);

    const { status, body } = await server.distribution(player);

    expect(status).toBe(200);
    const distribution = distributionResponse.parse(body);
    if (distribution.state !== 'drawn') throw new Error('Expected bars');
    expect(distribution.estimateCount).toBe(20);
    const expected = distributionBands.map(() => 0);
    expected[bandIndex('within 2×')] = 10;
    expected[bandIndex('10–20× too high')] = 6;
    expected[bandIndex('100–200× too low')] = 3;
    expected[bandIndex('2–5× too high')] = 1;
    expect(distribution.counts).toEqual(expected);
    expect(distribution.playerBand).toBe(bandIndex('2–5× too high'));
    // The 9 Estimates 10× and 100× off missed by more: 9 of the 19 others.
    expect(distribution.closerThanPercent).toBe(47);
  });

  it('counts the Estimates of each Daily Set date apart, so that a rerun has its own Distribution', async () => {
    const first = serverOn(dates.drawn);
    const rerun = serverOn(dates.rerun);
    const player = await rerun.estimate(trueAnswer);

    const { body } = await rerun.distribution(player);

    expect(distributionResponse.parse(body)).toEqual({
      state: 'too-few',
      estimateCount: 1,
    });
    // The first run keeps its 20.
    const firstPlayer = await first.estimate(trueAnswer);
    const { body: firstBody } = await first.distribution(firstPlayer);
    expect(distributionResponse.parse(firstBody).estimateCount).toBe(21);
  });

  it('serves the same Distribution for a few minutes, then a fresher one', async () => {
    const server = serverOn(dates.cached);
    await estimateMany(server, 19, trueAnswer);
    const player = await server.estimate(trueAnswer);
    expect(
      distributionResponse.parse((await server.distribution(player)).body)
        .estimateCount,
    ).toBe(20);

    await server.estimate(trueAnswer);
    server.wait(1);
    expect(
      distributionResponse.parse((await server.distribution(player)).body)
        .estimateCount,
    ).toBe(20);

    server.wait(2);
    expect(
      distributionResponse.parse((await server.distribution(player)).body)
        .estimateCount,
    ).toBe(21);
  });

  it('recomputes the Distribution of a question once its cache is dropped', async () => {
    const server = serverOn(dates.corrected);
    const player = await server.estimate(trueAnswer);
    expect(
      distributionResponse.parse((await server.distribution(player)).body)
        .estimateCount,
    ).toBe(1);

    await server.estimate(trueAnswer);
    server.cache.dropQuestion(question);

    expect(
      distributionResponse.parse((await server.distribution(player)).body)
        .estimateCount,
    ).toBe(2);
  });

  it('refuses a Player without an Estimate for the question in that Daily Set', async () => {
    const server = serverOn(dates.belowThreshold);

    const { status, body } = await server.distribution(randomUUID());

    expect(status).toBe(404);
    expect(distributionError.parse(body)).toEqual({ error: 'not-estimated' });
  });

  it.each([
    ['an invalid Player', 'not-a-uuid', 'invalid-player'],
    ['an invalid date', randomUUID(), 'invalid-date'],
  ])('refuses %s', async (_what, playerId, error) => {
    const app = createApp({ db });
    const date = error === 'invalid-date' ? '2026-02-30' : dates.drawn;

    const response = await app.request(
      distributionPath(date, question, playerId),
    );

    expect(response.status).toBe(400);
    expect(distributionError.parse(await response.json())).toEqual({ error });
  });
});
