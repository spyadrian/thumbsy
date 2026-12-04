import { describe, expect, it } from 'vitest';
import { datesTodaySomewhere, dayAfter, isTodaySomewhere } from './index';

// The earliest time zone is UTC+14 (Line Islands), the latest UTC−12 (Baker Island).
describe('isTodaySomewhere', () => {
  it('is false the last instant before midnight in UTC+14', () => {
    expect(
      isTodaySomewhere('2026-06-15', new Date('2026-06-14T09:59:59.999Z')),
    ).toBe(false);
  });

  it('is true from midnight in UTC+14, the first place to reach the date', () => {
    expect(
      isTodaySomewhere('2026-06-15', new Date('2026-06-14T10:00:00.000Z')),
    ).toBe(true);
  });

  it('is true on the date in UTC', () => {
    expect(
      isTodaySomewhere('2026-06-15', new Date('2026-06-15T00:00:00.000Z')),
    ).toBe(true);
    expect(
      isTodaySomewhere('2026-06-15', new Date('2026-06-15T23:59:59.999Z')),
    ).toBe(true);
  });

  it('is true until midnight in UTC−12, the last place to leave the date', () => {
    expect(
      isTodaySomewhere('2026-06-15', new Date('2026-06-16T11:59:59.999Z')),
    ).toBe(true);
  });

  it('is false from midnight in UTC−12', () => {
    expect(
      isTodaySomewhere('2026-06-15', new Date('2026-06-16T12:00:00.000Z')),
    ).toBe(false);
  });

  it('is false for a date further in the future or the past', () => {
    const now = new Date('2026-06-15T12:00:00.000Z');
    expect(isTodaySomewhere('2026-06-17', now)).toBe(false);
    expect(isTodaySomewhere('2026-06-13', now)).toBe(false);
    expect(isTodaySomewhere('2027-06-15', now)).toBe(false);
  });

  it('crosses the end of a year', () => {
    expect(
      isTodaySomewhere('2027-01-01', new Date('2026-12-31T10:00:00.000Z')),
    ).toBe(true);
    expect(
      isTodaySomewhere('2026-12-31', new Date('2027-01-01T11:59:59.999Z')),
    ).toBe(true);
  });

  it.each(['2026-02-30', '2026-6-15', '15/06/2026', '', 'today'])(
    'is false for %j, which is not a calendar date',
    (date) => {
      expect(isTodaySomewhere(date, new Date('2026-02-28T12:00:00Z'))).toBe(
        false,
      );
    },
  );
});

describe('datesTodaySomewhere', () => {
  it('spans two dates just after midnight UTC+14 reaches a new one', () => {
    expect(datesTodaySomewhere(new Date('2026-06-14T10:00:00.000Z'))).toEqual({
      oldest: '2026-06-13',
      newest: '2026-06-15',
    });
  });

  it('is the dates still open in UTC−12 and already open in UTC+14', () => {
    expect(datesTodaySomewhere(new Date('2026-06-15T12:00:00.000Z'))).toEqual({
      oldest: '2026-06-15',
      newest: '2026-06-16',
    });
    expect(datesTodaySomewhere(new Date('2026-06-16T11:59:59.999Z'))).toEqual({
      oldest: '2026-06-15',
      newest: '2026-06-17',
    });
  });

  it('crosses the end of a year', () => {
    expect(datesTodaySomewhere(new Date('2026-12-31T10:00:00.000Z'))).toEqual({
      oldest: '2026-12-30',
      newest: '2027-01-01',
    });
  });
});

describe('dayAfter', () => {
  it.each([
    ['2026-06-15', '2026-06-16'],
    ['2026-06-30', '2026-07-01'],
    ['2028-02-28', '2028-02-29'],
    ['2026-02-28', '2026-03-01'],
    ['2026-12-31', '2027-01-01'],
  ])('follows %s with %s', (date, next) => {
    expect(dayAfter(date)).toBe(next);
  });
});
