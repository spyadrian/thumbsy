import { describe, expect, it } from 'vitest';
import { groupThousands } from './index';

describe('groupThousands', () => {
  it.each([
    [0, '0'],
    [7, '7'],
    [999, '999'],
    [1_000, '1,000'],
    [12_345, '12,345'],
    [1_234_567, '1,234,567'],
    [-1_234, '-1,234'],
    [Number.MAX_SAFE_INTEGER, '9,007,199,254,740,991'],
  ])('writes %d as %s', (value, expected) => {
    expect(groupThousands(value)).toBe(expected);
  });

  it.each([1.5, Number.NaN, Number.POSITIVE_INFINITY, 2 ** 53])(
    'refuses %d, which is not a safe integer',
    (value) => {
      expect(() => groupThousands(value)).toThrow(RangeError);
    },
  );
});
