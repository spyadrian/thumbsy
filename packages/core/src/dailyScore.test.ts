import { describe, expect, it } from 'vitest';
import { dailyScore, formatMissFactor } from './index';

describe('dailyScore', () => {
  it('is the geometric mean of the three Miss Factors', () => {
    expect(dailyScore([2, 3, 12])).toBeCloseTo(4.16, 2);
    expect(formatMissFactor(dailyScore([2, 3, 12]))).toBe('4.2');
  });

  it('is 1 when every Estimate is exact', () => {
    expect(dailyScore([1, 1, 1])).toBe(1);
  });

  it('equals the Miss Factor when all three are the same', () => {
    expect(dailyScore([5, 5, 5])).toBeCloseTo(5, 10);
  });

  it('does not let one very bad Estimate wipe out two good ones', () => {
    expect(dailyScore([1, 1, 1_000])).toBeCloseTo(10, 10);
  });

  it.each([[[]], [[2, 0.5, 3]], [[2, Number.NaN, 3]]])(
    'refuses %j, which are not Miss Factors',
    (factors) => {
      expect(() => dailyScore(factors)).toThrow(RangeError);
    },
  );
});
