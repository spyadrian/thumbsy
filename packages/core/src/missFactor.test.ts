import { describe, expect, it } from 'vitest';
import { missFactor } from './index';

describe('missFactor', () => {
  it('is 1× and exact when the Estimate equals the True Answer', () => {
    expect(missFactor(1, 1)).toEqual({ factor: 1, direction: 'exact' });
    expect(missFactor(3_200_000_000, 3_200_000_000)).toEqual({
      factor: 1,
      direction: 'exact',
    });
  });

  it.each([
    [200, 100, 2],
    [1_000, 100, 10],
    [150, 100, 1.5],
    [101, 100, 1.01],
    [1_000_000, 1, 1_000_000],
  ])(
    'is too high when %d is estimated for a True Answer of %d: %d×',
    (estimate, trueAnswer, factor) => {
      expect(missFactor(estimate, trueAnswer)).toEqual({
        factor,
        direction: 'too high',
      });
    },
  );

  it.each([
    [50, 100, 2],
    [10, 100, 10],
    [40, 100, 2.5],
    [1, 1_000_000, 1_000_000],
  ])(
    'is too low when %d is estimated for a True Answer of %d: %d×',
    (estimate, trueAnswer, factor) => {
      expect(missFactor(estimate, trueAnswer)).toEqual({
        factor,
        direction: 'too low',
      });
    },
  );

  it.each([
    [2, 1],
    [7, 3],
    [1_234, 5_678],
    [1, Number.MAX_SAFE_INTEGER],
    [999_999_937, 3],
  ])(
    'counts %d against %d the same as the other way round, in the opposite direction',
    (a, b) => {
      const one = missFactor(a, b);
      const other = missFactor(b, a);
      expect(one.factor).toBe(other.factor);
      expect([one.direction, other.direction].sort()).toEqual([
        'too high',
        'too low',
      ]);
    },
  );

  it('counts overestimating and underestimating by the same ratio the same', () => {
    expect(missFactor(300, 100).factor).toBe(missFactor(100, 300).factor);
    expect(missFactor(300, 100).factor).toBe(3);
    expect(missFactor(100, 300).factor).toBe(3);
  });

  it('is never below 1', () => {
    for (const [estimate, trueAnswer] of [
      [1, 2],
      [2, 1],
      [99, 100],
      [100, 99],
    ] as const) {
      expect(missFactor(estimate, trueAnswer).factor).toBeGreaterThan(1);
    }
  });

  it.each([0, -5, 1.5, Number.NaN, Number.POSITIVE_INFINITY, 2 ** 53])(
    'refuses an Estimate of %d, which is not an integer of at least 1',
    (estimate) => {
      expect(() => missFactor(estimate, 100)).toThrow(RangeError);
    },
  );

  it.each([0, -5, 1.5, Number.NaN, 2 ** 53])(
    'refuses a True Answer of %d, which is not an integer of at least 1',
    (trueAnswer) => {
      expect(() => missFactor(100, trueAnswer)).toThrow(RangeError);
    },
  );
});
