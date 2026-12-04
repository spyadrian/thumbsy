import { describe, expect, it } from 'vitest';
import { maxEstimateDigits, parseEstimate, pressPadKey } from './index';

describe('pressPadKey', () => {
  it('appends a digit to the Estimate being typed', () => {
    expect(pressPadKey('320', '0')).toBe('3200');
  });

  it('ignores a zero typed first, so that there is never a leading zero', () => {
    expect(pressPadKey('', '0')).toBe('');
  });

  it('accepts up to 15 digits, a quadrillion minus one at most', () => {
    expect(pressPadKey('99999999999999', '9')).toBe('999999999999999');
    expect(maxEstimateDigits).toBe(15);
  });

  it('ignores a digit beyond the 15th', () => {
    expect(pressPadKey('999999999999999', '9')).toBe('999999999999999');
  });

  it('keeps the longest Estimate an exact, sendable integer', () => {
    expect(parseEstimate('999999999999999')).toBe(999_999_999_999_999);
  });

  it('still deletes at the maximum length', () => {
    expect(pressPadKey('999999999999999', 'delete')).toBe('99999999999999');
  });

  it('removes the last digit on delete', () => {
    expect(pressPadKey('3200', 'delete')).toBe('320');
  });

  it('leaves an empty Estimate empty on delete', () => {
    expect(pressPadKey('', 'delete')).toBe('');
  });
});
