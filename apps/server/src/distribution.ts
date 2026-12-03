import {
  distributionQuery,
  type DistributionError,
  type DistributionResponse,
} from '@thumbsy/contract';
import {
  distributionThreshold,
  placeInDistribution,
  tallyDistribution,
} from '@thumbsy/core';
import { and, eq } from 'drizzle-orm';
import type { Database } from './database';
import type { DistributionCache } from './distributionCache';
import { readPlayerRequest, refuse, type Refusal } from './refusal';
import { estimates, questions } from './schema';

export type DistributionOutcome =
  | { ok: true; distribution: DistributionResponse }
  | Refusal<DistributionError['error'], 400 | 404>;

/**
 * Where a Player's Estimate sits among all Estimates for a question in the
 * Daily Set of a date. Only a Player who has estimated it may see it, since
 * the bands are placed around the True Answer.
 */
export async function readDistribution(
  db: Database,
  cache: DistributionCache,
  now: Date,
  date: string,
  questionId: string,
  query: unknown,
): Promise<DistributionOutcome> {
  const request = readPlayerRequest(date, query, distributionQuery);
  if (!request.ok) return request;

  const [own] = await db
    .select({ value: estimates.value, trueAnswer: questions.trueAnswer })
    .from(estimates)
    .innerJoin(questions, eq(questions.id, estimates.questionId))
    .where(
      and(
        eq(estimates.playerId, request.playerId),
        eq(estimates.questionId, questionId),
        eq(estimates.dailySetDate, date),
      ),
    );
  if (!own) {
    return refuse(404, 'not-estimated');
  }

  const tally = await cache.read(questionId, date, now, async () => {
    const rows = await db
      .select({ value: estimates.value })
      .from(estimates)
      .where(
        and(
          eq(estimates.questionId, questionId),
          eq(estimates.dailySetDate, date),
        ),
      );
    return tallyDistribution(
      rows.map((row) => row.value),
      own.trueAnswer,
    );
  });

  if (tally.estimateCount < distributionThreshold) {
    return {
      ok: true,
      distribution: { state: 'too-few', estimateCount: tally.estimateCount },
    };
  }
  const place = placeInDistribution(tally, own.value, own.trueAnswer);
  return {
    ok: true,
    distribution: {
      state: 'drawn',
      estimateCount: tally.estimateCount,
      counts: tally.counts,
      playerBand: place.band,
      closerThanPercent: place.closerThanPercent,
    },
  };
}
