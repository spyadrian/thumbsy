import { groupThousands } from './groupThousands';
import { missFactor } from './missFactor';

/** Fewer Estimates than this, and the Distribution is not drawn. */
export const distributionThreshold = 20;

export interface DistributionBand {
  /** Which side of the True Answer; the centre band straddles it. */
  side: 'too low' | 'centre' | 'too high';
  /** The smallest Miss Factor in the band. */
  from: number;
  /** The Miss Factor where the next band starts; none for an extreme band. */
  to: number | undefined;
  label: string;
}

/** Where the side bands start and end, on a 1-2-5 log scale up to 1,000×. */
const edges = [2, 5, 10, 20, 50, 100, 200, 500, 1_000];

function sideBands(side: 'too low' | 'too high'): DistributionBand[] {
  return edges.map((from, index) => {
    const to = edges[index + 1];
    const label =
      to === undefined
        ? `${groupThousands(from)}× or more ${side}`
        : `${groupThousands(from)}–${groupThousands(to)}× ${side}`;
    return { side, from, to, label };
  });
}

/**
 * The Miss Factor bands of the Distribution, on a log axis centred on the
 * True Answer: from far too low, through "within 2×", to far too high, with
 * open-ended extreme bands so that absurd Estimates do not flatten the chart.
 */
export const distributionBands: readonly DistributionBand[] = [
  ...sideBands('too low').reverse(),
  { side: 'centre', from: 1, to: 2, label: 'within 2×' },
  ...sideBands('too high'),
];

const centre = edges.length;

/** The index in `distributionBands` of the band an Estimate falls in. */
export function distributionBandOf(
  estimate: number,
  trueAnswer: number,
): number {
  const { factor, direction } = missFactor(estimate, trueAnswer);
  let steps = 0;
  while (steps < edges.length && factor >= (edges[steps] ?? Infinity)) {
    steps += 1;
  }
  return direction === 'too low' ? centre - steps : centre + steps;
}

/** The Estimates of a question in a Daily Set, counted by band. */
export interface DistributionTally {
  estimateCount: number;
  /** How many Estimates fall in each band of `distributionBands`. */
  counts: number[];
  /** Every Miss Factor, smallest first, to place a Player among them. */
  missFactors: number[];
}

export function tallyDistribution(
  estimates: readonly number[],
  trueAnswer: number,
): DistributionTally {
  const counts = distributionBands.map(() => 0);
  for (const estimate of estimates) {
    const band = distributionBandOf(estimate, trueAnswer);
    counts[band] = (counts[band] ?? 0) + 1;
  }
  const missFactors = estimates
    .map((estimate) => missFactor(estimate, trueAnswer).factor)
    .sort((a, b) => a - b);
  return { estimateCount: estimates.length, counts, missFactors };
}

export interface DistributionPlace {
  /** The index in `distributionBands` of the Player's band. */
  band: number;
  /**
   * The share of the other Players' Estimates that missed by more, in percent
   * rounded down.
   */
  closerThanPercent: number;
}

/**
 * Where a Player's Estimate sits in a tally of Estimates. The tally holds the
 * Player's own Estimate, which is left out of the share: the best of twenty
 * Estimates is closer than 100% of players.
 */
export function placeInDistribution(
  tally: DistributionTally,
  estimate: number,
  trueAnswer: number,
): DistributionPlace {
  const own = missFactor(estimate, trueAnswer).factor;
  const { missFactors } = tally;
  // Binary search for the first Miss Factor larger than the Player's.
  let low = 0;
  let high = missFactors.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if ((missFactors[middle] ?? Infinity) > own) high = middle;
    else low = middle + 1;
  }
  const worse = missFactors.length - low;
  const others = missFactors.length - 1;
  return {
    band: distributionBandOf(estimate, trueAnswer),
    // A cached tally may predate the Player's Estimate: never above 100%.
    closerThanPercent:
      others <= 0 ? 0 : Math.min(100, Math.floor((worse * 100) / others)),
  };
}
