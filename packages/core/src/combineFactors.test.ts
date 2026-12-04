import { describe, expect, it } from 'vitest';
import { combineFactors } from './index';

describe('combineFactors', () => {
  it('multiplies the Factors of a Breakdown', () => {
    expect(
      combineFactors([
        { value: 30, operation: 'multiply' },
        { value: 7, operation: 'multiply' },
        { value: 365, operation: 'multiply' },
      ]),
    ).toBe(76_650);
  });

  it('divides by a Factor marked as a divisor', () => {
    expect(
      combineFactors([
        { value: 5, operation: 'multiply' },
        { value: 86_400, operation: 'multiply' },
        { value: 180, operation: 'divide' },
      ]),
    ).toBe(2_400);
  });

  it('keeps proportions below 1', () => {
    expect(
      combineFactors([
        { value: 2_000, operation: 'multiply' },
        { value: 0.25, operation: 'multiply' },
      ]),
    ).toBe(500);
  });
});
