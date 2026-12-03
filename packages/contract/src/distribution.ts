import { z } from 'zod';

/** Route pattern for the Distribution of a question in the Daily Set of a date. */
export const distributionRoute =
  '/api/daily-sets/:date/questions/:questionId/distribution';

/** The query of a Distribution request: whose Estimate to place. */
export const distributionQuery = z.object({
  /** The anonymous Player identifier generated on the device. */
  playerId: z.uuid(),
});

export type DistributionQuery = z.infer<typeof distributionQuery>;

export function distributionPath(
  date: string,
  questionId: string,
  playerId: string,
): string {
  const path = distributionRoute
    .replace(':date', encodeURIComponent(date))
    .replace(':questionId', encodeURIComponent(questionId));
  const query: DistributionQuery = { playerId };
  return `${path}?playerId=${encodeURIComponent(query.playerId)}`;
}

const estimateCount = z.number().int().min(0);

/**
 * Where a Player's Estimate sits among all Estimates for a question in the
 * Daily Set of a date. Too few Estimates and no bars are sent.
 */
export const distributionResponse = z.discriminatedUnion('state', [
  z.object({ state: z.literal('too-few'), estimateCount }),
  z.object({
    state: z.literal('drawn'),
    estimateCount,
    /** How many Estimates fall in each band, in the order of core's `distributionBands`. */
    counts: z.array(z.number().int().min(0)),
    /** The index of the Player's band. */
    playerBand: z.number().int().min(0),
    /** The share of Estimates that missed by more than the Player's, in percent. */
    closerThanPercent: z.number().int().min(0).max(100),
  }),
]);

export type DistributionResponse = z.infer<typeof distributionResponse>;

export const distributionError = z.object({
  error: z.enum([
    'invalid-date',
    'invalid-player',
    /** The Player has no Estimate for this question in this Daily Set. */
    'not-estimated',
  ]),
});

export type DistributionError = z.infer<typeof distributionError>;
