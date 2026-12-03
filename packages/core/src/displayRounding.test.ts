import { describe, expect, it } from 'vitest';
import { formatFactorValue, formatMissFactor } from './index';

describe('formatMissFactor', () => {
  it.each([
    [1, '1'],
    [2, '2'],
    [1.04, '1'],
    [1.26, '1.3'],
    [9.94, '9.9'],
    [9.96, '10'],
    [12.4, '12'],
    [1_234.6, '1,235'],
  ])('writes a Miss Factor of %d as %s', (factor, expected) => {
    expect(formatMissFactor(factor)).toBe(expected);
  });
});

describe('formatFactorValue', () => {
  it.each([
    [86_400, '86,400'],
    [7, '7'],
    [0.25, '0.25'],
    [2.5, '2.5'],
    [0.125, '0.125'],
    [1_500.5, '1,500.5'],
  ])('writes a Factor of %d as %s', (value, expected) => {
    expect(formatFactorValue(value)).toBe(expected);
  });
});
