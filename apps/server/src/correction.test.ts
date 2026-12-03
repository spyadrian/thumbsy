import {
  dailySetPath,
  dailySetResponse,
  distributionPath,
  distributionResponse,
  estimatePath,
  publishQuestionsPath,
  publishQuestionsResponse,
  reveal,
  type QuestionFile,
} from '@thumbsy/contract';
import { dailyScore, distributionBandOf } from '@thumbsy/core';
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, inject, it } from 'vitest';
import { createApp } from './app';
import { connectDatabase } from './database';
import { createDistributionCache } from './distributionCache';
import { scheduleDailySets } from './sampleDailySets';

const adminSecret = 'test-admin-secret';
const { db, close } = connectDatabase(inject('databaseUrl'));

afterAll(close);

// Dates of this file only, so that no other test plays them.
const dates = {
  results: '2026-11-21',
  distribution: '2026-11-22',
  wording: '2026-11-23',
  sources: '2026-11-24',
  afterwards: '2026-11-25',
  unit: '2026-11-26',
};

/** A valid question under an identifier no other test uses. */
function newQuestion(trueAnswer: number): QuestionFile {
  return {
    id: `test-${randomUUID()}`,
    wording: 'How many kettles boil in Ashgrove each day in 2025?',
    frame: { place: 'in Ashgrove', period: 'each day in 2025' },
    unit: 'kettles',
    trueAnswer,
    sources: [
      { title: 'Ashgrove census (fictional)', url: 'https://example.org/a' },
    ],
    breakdown: breakdownOf(trueAnswer),
  };
}

/** Factors that combine exactly to a True Answer. */
function breakdownOf(trueAnswer: number): QuestionFile['breakdown'] {
  return {
    factors: [
      {
        label: 'Homes',
        value: trueAnswer / 2,
        unit: 'homes',
        operation: 'multiply',
      },
      {
        label: 'Boils per home',
        value: 2,
        unit: 'boils',
        operation: 'multiply',
      },
    ],
  };
}

/** The question republished with a corrected True Answer and Breakdown. */
function correctedTo(question: QuestionFile, trueAnswer: number): QuestionFile {
  return { ...question, trueAnswer, breakdown: breakdownOf(trueAnswer) };
}

/**
 * A server at midday UTC of a date, whose Daily Set is three freshly
 * published questions. Its Distribution cache never expires on its own, so
 * a fresher Distribution can only come from a dropped cache.
 */
async function serverWithNewDailySet(date: string) {
  const app = createApp({
    db,
    now: () => new Date(`${date}T12:00:00.000Z`),
    distributionCache: createDistributionCache({ ttlMs: Infinity }),
    adminSecret,
  });
  const questions = [newQuestion(6000), newQuestion(500), newQuestion(80)];
  const server = {
    questions,
    async publish(published: readonly QuestionFile[]) {
      const response = await app.request(publishQuestionsPath, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminSecret}`,
        },
        body: JSON.stringify({ questions: published }),
      });
      expect(response.status).toBe(200);
      return publishQuestionsResponse.parse(await response.json()).questions;
    },
    async estimate(
      questionId: string,
      estimate: number,
      playerId: string = randomUUID(),
    ) {
      const response = await app.request(estimatePath(questionId), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerId, date, estimate }),
      });
      expect(response.status).toBe(201);
      return { playerId, reveal: reveal.parse(await response.json()) };
    },
    async reveals(playerId: string) {
      const response = await app.request(dailySetPath(date, playerId));
      expect(response.status).toBe(200);
      return dailySetResponse
        .parse(await response.json())
        .questions.map((question) => question.reveal);
    },
    async distribution(questionId: string, playerId: string) {
      const response = await app.request(
        distributionPath(date, questionId, playerId),
      );
      expect(response.status).toBe(200);
      return distributionResponse.parse(await response.json());
    },
  };
  await server.publish(questions);
  const [first, second, third] = questions;
  await scheduleDailySets(db, [date], [first!.id, second!.id, third!.id]);
  return server;
}

describe('correcting a published question', () => {
  it('makes reveals and the Daily Score follow the corrected True Answer', async () => {
    const server = await serverWithNewDailySet(dates.results);
    const [first, second, third] = server.questions as [
      QuestionFile,
      QuestionFile,
      QuestionFile,
    ];
    const player = randomUUID();
    await server.estimate(first.id, 6000, player);
    await server.estimate(second.id, 500, player);
    await server.estimate(third.id, 80, player);
    const before = await server.reveals(player);
    expect(before.map((shown) => shown?.corrected)).toEqual([
      false,
      false,
      false,
    ]);
    expect(dailyScore(before.map((shown) => shown!.missFactor))).toBe(1);

    const outcomes = await server.publish([correctedTo(first, 3000)]);

    expect(outcomes).toEqual([
      {
        id: first.id,
        outcome: 'updated',
        changed: ['trueAnswer', 'breakdown'],
      },
    ]);
    const after = await server.reveals(player);
    expect(after[0]).toMatchObject({
      estimate: 6000,
      trueAnswer: 3000,
      missFactor: 2,
      direction: 'too high',
      corrected: true,
    });
    expect(after.slice(1).map((shown) => shown?.corrected)).toEqual([
      false,
      false,
    ]);
    expect(dailyScore(after.map((shown) => shown!.missFactor))).toBeCloseTo(
      Math.cbrt(2),
    );
  });

  it('reveals the corrected True Answer to a Player answering afterwards', async () => {
    const server = await serverWithNewDailySet(dates.afterwards);
    const [first] = server.questions as [QuestionFile];
    await server.publish([correctedTo(first, 3000)]);

    const { reveal: shown } = await server.estimate(first.id, 3000);

    expect(shown).toMatchObject({
      trueAnswer: 3000,
      missFactor: 1,
      corrected: true,
    });
  });

  it('drops the cached Distribution so that it follows the corrected True Answer', async () => {
    const server = await serverWithNewDailySet(dates.distribution);
    const [first] = server.questions as [QuestionFile];
    const players: string[] = [];
    for (let index = 0; index < 20; index += 1) {
      players.push((await server.estimate(first.id, 6000)).playerId);
    }
    const player = players[0]!;
    const exact = distributionBandOf(6000, 6000);
    const twiceTooHigh = distributionBandOf(6000, 3000);
    const before = await server.distribution(first.id, player);
    expect(before.state === 'drawn' && before.counts[exact]).toBe(20);

    await server.publish([correctedTo(first, 3000)]);

    const after = await server.distribution(first.id, player);
    expect(after).toMatchObject({ state: 'drawn', playerBand: twiceTooHigh });
    expect(after.state === 'drawn' && after.counts[twiceTooHigh]).toBe(20);
    expect(after.state === 'drawn' && after.counts[exact]).toBe(0);
  });

  it('marks a question corrected when its Sources or Breakdown change', async () => {
    const server = await serverWithNewDailySet(dates.sources);
    const [first, second] = server.questions as [QuestionFile, QuestionFile];
    const player = randomUUID();
    await server.estimate(first.id, 6000, player);
    await server.estimate(second.id, 500, player);

    await server.publish([
      {
        ...first,
        sources: [
          { title: 'Ashgrove water board', url: 'https://example.org/b' },
        ],
      },
      {
        ...second,
        breakdown: { ...second.breakdown, dimension: 'A kettle holds 1.7 l' },
      },
    ]);

    const [firstShown, secondShown] = await server.reveals(player);
    expect(firstShown).toMatchObject({
      corrected: true,
      sources: [{ title: 'Ashgrove water board' }],
    });
    expect(secondShown).toMatchObject({
      corrected: true,
      breakdown: { dimension: 'A kettle holds 1.7 l' },
    });
  });

  it('treats a change of unit as a correction: marks it corrected and recounts its Distribution', async () => {
    const server = await serverWithNewDailySet(dates.unit);
    const [first] = server.questions as [QuestionFile];
    const { playerId: player } = await server.estimate(first.id, 6000);
    expect((await server.distribution(first.id, player)).estimateCount).toBe(1);
    await server.estimate(first.id, 6000);

    const outcomes = await server.publish([{ ...first, unit: 'litres' }]);

    expect(outcomes).toEqual([
      { id: first.id, outcome: 'updated', changed: ['unit'] },
    ]);
    expect((await server.reveals(player))[0]).toMatchObject({
      corrected: true,
    });
    // The cache never expires on its own: only a dropped one counts the second.
    expect((await server.distribution(first.id, player)).estimateCount).toBe(2);
  });

  it('does not mark a question corrected when only its wording changes', async () => {
    const server = await serverWithNewDailySet(dates.wording);
    const [, second] = server.questions as [QuestionFile, QuestionFile];
    const player = randomUUID();
    await server.estimate(second.id, 500, player);

    await server.publish([
      { ...second, wording: 'How many kettles boil in Ashgrove each day?' },
    ]);

    expect((await server.reveals(player))[1]).toMatchObject({
      corrected: false,
    });
  });
});
