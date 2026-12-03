import type { DistributionTally } from '@thumbsy/core';

/** How long a Distribution is served before it is computed again. */
export const distributionCacheTtlMs = 2 * 60_000;

/**
 * Keeps the tally of each question in each Daily Set for a few minutes, so
 * that the Distribution is not recounted on every reveal.
 */
export interface DistributionCache {
  /** The cached tally if still fresh at `now`, else a newly computed one. */
  read(
    questionId: string,
    date: string,
    now: Date,
    compute: () => Promise<DistributionTally>,
  ): Promise<DistributionTally>;
  /** Forgets every tally of a question, as when its True Answer is corrected. */
  dropQuestion(questionId: string): void;
}

interface Entry {
  tally: Promise<DistributionTally>;
  computedAt: number;
}

export function createDistributionCache({
  ttlMs = distributionCacheTtlMs,
}: { ttlMs?: number } = {}): DistributionCache {
  // Question → Daily Set date → tally.
  const entries = new Map<string, Map<string, Entry>>();

  return {
    read(questionId, date, now, compute) {
      let byDate = entries.get(questionId);
      if (!byDate) {
        byDate = new Map();
        entries.set(questionId, byDate);
      }
      const cached = byDate.get(date);
      if (cached && now.getTime() - cached.computedAt < ttlMs) {
        return cached.tally;
      }
      const tally = compute();
      const entry = { tally, computedAt: now.getTime() };
      byDate.set(date, entry);
      // A failed computation must not be served from the cache.
      tally.catch(() => {
        if (byDate.get(date) === entry) byDate.delete(date);
      });
      return tally;
    },
    dropQuestion(questionId) {
      entries.delete(questionId);
    },
  };
}
