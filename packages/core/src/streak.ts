/**
 * A Player's Streak: how many consecutive calendar dates they have completed
 * the Daily Set, ending on the last date they completed.
 */
export interface Streak {
  length: number;
  /** The last calendar date completed, written YYYY-MM-DD. */
  lastDate: string;
}

const day = 24 * 60 * 60 * 1000;

/**
 * The Streak after completing the Daily Set of a calendar date, written
 * YYYY-MM-DD. The day after the last date extends it; a later date starts
 * over at 1. A date already counted, or earlier than the last one (a Player
 * who flew west back into a date), leaves it unchanged. A Daily Set served
 * from the archive counts like any other: only its date matters.
 */
export function recordCompletion(
  streak: Streak | undefined,
  date: string,
): Streak {
  if (!streak) return { length: 1, lastDate: date };
  if (date <= streak.lastDate) return streak;
  const consecutive = Date.parse(date) - Date.parse(streak.lastDate) === day;
  return { length: consecutive ? streak.length + 1 : 1, lastDate: date };
}
