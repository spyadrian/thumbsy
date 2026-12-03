import { describe, expect, it } from 'vitest';
import { parseEstimate } from './index';

describe('parseEstimate', () => {
  it.each([
    ['1', 1],
    ['42', 42],
    ['3200000000', 3_200_000_000],
    ['3,200,000,000', 3_200_000_000],
    [' 12 ', 12],
    ['9007199254740991', Number.MAX_SAFE_INTEGER],
  ])('reads %j as %d', (text, expected) => {
    expect(parseEstimate(text)).toBe(expected);
  });

  it.each([
    '',
    '   ',
    '0',
    '000',
    '007',
    '-5',
    '+5',
    '1.5',
    '1e6',
    '12abc',
    '1,2,3,',
    '9007199254740992',
  ])('refuses %j, which is not an integer of at least 1', (text) => {
    expect(parseEstimate(text)).toBeUndefined();
  });
});
