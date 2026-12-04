const hour = 60 * 60 * 1000;

/** UTC+14, the first time zone to reach a date (Line Islands). */
const earliestOffset = 14 * hour;
/** UTC−12, the last time zone to leave a date (Baker Island). */
const latestOffset = -12 * hour;

const calendarDatePattern = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Whether a calendar date, written YYYY-MM-DD, is today somewhere on Earth at
 * this instant: it has started in the earliest time zone and not yet ended in
 * the latest one.
 */
export function isTodaySomewhere(date: string, now: Date): boolean {
  if (!isCalendarDate(date)) return false;
  const { oldest, newest } = datesTodaySomewhere(now);
  return oldest <= date && date <= newest;
}

/**
 * The calendar dates that are today somewhere on Earth at this instant, from
 * the one the latest time zone is still on to the one the earliest time zone
 * has reached. Every date between them is today somewhere too.
 */
export function datesTodaySomewhere(now: Date): {
  oldest: string;
  newest: string;
} {
  return {
    oldest: utcDate(now.getTime() + latestOffset),
    newest: utcDate(now.getTime() + earliestOffset),
  };
}

/** Whether the text is a real calendar date written YYYY-MM-DD. */
export function isCalendarDate(text: string): boolean {
  const match = calendarDatePattern.exec(text);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

/** The calendar date after a date written YYYY-MM-DD. */
export function dayAfter(date: string): string {
  const next = new Date(`${date}T00:00:00.000Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return next.toISOString().slice(0, 10);
}

function utcDate(time: number): string {
  return new Date(time).toISOString().slice(0, 10);
}
