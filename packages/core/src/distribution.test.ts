import { describe, expect, it } from 'vitest';
import {
  distributionBandOf,
  distributionBands,
  placeInDistribution,
  tallyDistribution,
} from './index';

function labelOf(estimate: number, trueAnswer: number): string {
  const band = distributionBands[distributionBandOf(estimate, trueAnswer)];
  if (!band) throw new Error('No band');
  return band.label;
}

describe('distributionBands', () => {
  it('runs on a log axis from far too low, through the True Answer, to far too high', () => {
    expect(distributionBands.map((band) => band.label)).toEqual([
      '1,000× or more too low',
      '500–1,000× too low',
      '200–500× too low',
      '100–200× too low',
      '50–100× too low',
      '20–50× too low',
      '10–20× too low',
      '5–10× too low',
      '2–5× too low',
      'within 2×',
      '2–5× too high',
      '5–10× too high',
      '10–20× too high',
      '20–50× too high',
      '50–100× too high',
      '100–200× too high',
      '200–500× too high',
      '500–1,000× too high',
      '1,000× or more too high',
    ]);
  });
});

describe('distributionBandOf', () => {
  it.each([
    [100, 100, 'within 2×'],
    [199, 100, 'within 2×'],
    [51, 100, 'within 2×'],
    [200, 100, '2–5× too high'],
    [50, 100, '2–5× too low'],
    [499, 100, '2–5× too high'],
    [500, 100, '5–10× too high'],
    [21, 100, '2–5× too low'],
    [20, 100, '5–10× too low'],
    [99_999, 100, '500–1,000× too high'],
    [100_000, 100, '1,000× or more too high'],
    [10_000_000_000, 100, '1,000× or more too high'],
    [1_001, 1_000_000, '500–1,000× too low'],
    [1_000, 1_000_000, '1,000× or more too low'],
    [1, 1_000_000, '1,000× or more too low'],
  ])(
    'puts an Estimate of %d for a True Answer of %d in the band %s',
    (estimate, trueAnswer, label) => {
      expect(labelOf(estimate, trueAnswer)).toBe(label);
    },
  );
});

describe('tallyDistribution and placeInDistribution', () => {
  // True Answer 100: two within 2×, one 2–5× too low, one 5–10× too high,
  // one 1,000× or more too high.
  const tally = tallyDistribution([100, 150, 30, 700, 500_000], 100);

  it('counts the Estimates of each band', () => {
    expect(tally.estimateCount).toBe(5);
    expect(tally.counts).toHaveLength(distributionBands.length);
    expect(tally.counts[indexOf('within 2×')]).toBe(2);
    expect(tally.counts[indexOf('2–5× too low')]).toBe(1);
    expect(tally.counts[indexOf('5–10× too high')]).toBe(1);
    expect(tally.counts[indexOf('1,000× or more too high')]).toBe(1);
    expect(tally.counts.reduce((sum, count) => sum + count, 0)).toBe(5);
  });

  it("says what share of the other Players' Estimates, in percent rounded down, missed by more than the Player", () => {
    // The tally holds the Player's own Estimate, which is not counted.
    // 150 misses by 1.5×: 30, 700 and 500,000 miss by more, 3 of the 4 others.
    expect(placeInDistribution(tally, 150, 100)).toEqual({
      band: indexOf('within 2×'),
      closerThanPercent: 75,
    });
    // 30 misses by 3.33×: 700 and 500,000 miss by more, 2 of 4.
    expect(placeInDistribution(tally, 30, 100).closerThanPercent).toBe(50);
    // 500,000 misses by the most: nobody missed by more.
    expect(placeInDistribution(tally, 500_000, 100).closerThanPercent).toBe(0);
  });

  it('says 100% for the best of twenty Estimates', () => {
    const twenty = tallyDistribution(
      Array.from({ length: 20 }, (_, index) => 100 + index * 10),
      100,
    );
    expect(placeInDistribution(twenty, 100, 100).closerThanPercent).toBe(100);
  });

  it('does not count a tie as missing by more', () => {
    // An exact Estimate ties with the other exact one: 3 of the 4 others.
    const tied = tallyDistribution([100, 100, 30, 700, 500_000], 100);
    expect(placeInDistribution(tied, 100, 100).closerThanPercent).toBe(75);
  });

  it('rounds down', () => {
    const four = tallyDistribution([100, 101, 102, 103], 100);
    expect(placeInDistribution(four, 101, 100).closerThanPercent).toBe(66);
  });

  it('never says more than 100%, even from a tally older than the Estimate', () => {
    const stale = tallyDistribution([200, 300, 400], 100);
    expect(placeInDistribution(stale, 100, 100).closerThanPercent).toBe(100);
  });
});

function indexOf(label: string): number {
  return distributionBands.findIndex((band) => band.label === label);
}
