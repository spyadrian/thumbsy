import { describe, expect, it } from 'vitest';
import { recordCompletion } from './index';

describe('recordCompletion', () => {
  it('starts a Streak of 1 on the first completed Daily Set', () => {
    expect(recordCompletion(undefined, '2026-06-15')).toEqual({
      length: 1,
      lastDate: '2026-06-15',
    });
  });

  it('increments the Streak when yesterday was completed', () => {
    expect(
      recordCompletion({ length: 4, lastDate: '2026-06-14' }, '2026-06-15'),
    ).toEqual({ length: 5, lastDate: '2026-06-15' });
  });

  it('counts consecutive dates across a month, a year and a leap day', () => {
    expect(
      recordCompletion({ length: 1, lastDate: '2026-06-30' }, '2026-07-01'),
    ).toEqual({ length: 2, lastDate: '2026-07-01' });
    expect(
      recordCompletion({ length: 1, lastDate: '2026-12-31' }, '2027-01-01'),
    ).toEqual({ length: 2, lastDate: '2027-01-01' });
    expect(
      recordCompletion({ length: 1, lastDate: '2028-02-28' }, '2028-02-29'),
    ).toEqual({ length: 2, lastDate: '2028-02-29' });
    expect(
      recordCompletion({ length: 1, lastDate: '2028-02-29' }, '2028-03-01'),
    ).toEqual({ length: 2, lastDate: '2028-03-01' });
  });

  it('resets the Streak to 1 after a missed date', () => {
    expect(
      recordCompletion({ length: 9, lastDate: '2026-06-13' }, '2026-06-15'),
    ).toEqual({ length: 1, lastDate: '2026-06-15' });
  });

  it('does not count the same date twice', () => {
    const streak = { length: 3, lastDate: '2026-06-15' };
    expect(recordCompletion(streak, '2026-06-15')).toEqual(streak);
  });

  describe('a Player who changes time zone', () => {
    it('keeps the Streak when flying west lands them on the date they already completed', () => {
      // Completed 15 June in Tokyo, then flew to Honolulu where it is still 15 June.
      const streak = { length: 3, lastDate: '2026-06-15' };
      expect(recordCompletion(streak, '2026-06-15')).toEqual(streak);
    });

    it('keeps the Streak when flying west lands them on an earlier date', () => {
      // Completed 16 June in Kiritimati (UTC+14), then flew to Baker Island
      // (UTC−12) where it is 15 June again: that Daily Set does not count
      // twice and does not break the Streak.
      const streak = { length: 3, lastDate: '2026-06-16' };
      const afterFlight = recordCompletion(streak, '2026-06-15');
      expect(afterFlight).toEqual(streak);
      expect(recordCompletion(afterFlight, '2026-06-17')).toEqual({
        length: 4,
        lastDate: '2026-06-17',
      });
    });

    it('increments the Streak when flying east lands them on the next date', () => {
      // Completed 15 June in Honolulu, then landed in Tokyo on 16 June.
      expect(
        recordCompletion({ length: 3, lastDate: '2026-06-15' }, '2026-06-16'),
      ).toEqual({ length: 4, lastDate: '2026-06-16' });
    });

    it('resets the Streak when flying east skips a whole date they did not play', () => {
      // Completed 15 June at Baker Island (UTC−12), then landed in Kiritimati
      // (UTC+14) on 17 June: 16 June was never played.
      expect(
        recordCompletion({ length: 3, lastDate: '2026-06-15' }, '2026-06-17'),
      ).toEqual({ length: 1, lastDate: '2026-06-17' });
    });
  });
});
