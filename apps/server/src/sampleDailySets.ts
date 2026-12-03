import { asc, sql } from 'drizzle-orm';
import type { Database } from './database';
import { dailySets, questions } from './schema';

/**
 * Schedules the same Daily Set on each date, made of the first three sample
 * questions by identifier, so that development and tests always have one to
 * play. Dates already scheduled keep their Daily Set. Ticket 11 replaces
 * this with the random draw.
 */
export async function scheduleSampleDailySets(
  db: Database,
  dates: readonly string[],
): Promise<void> {
  const firstThree = await db
    .select({ id: questions.id })
    .from(questions)
    .orderBy(asc(questions.id))
    .limit(3);
  const [first, second, third] = firstThree;
  if (!first || !second || !third) {
    throw new Error('A Daily Set needs at least three sample questions');
  }
  await scheduleDailySets(db, dates, [first.id, second.id, third.id]);
}

/** Schedules the same three questions, in order, on each date not yet scheduled. */
export async function scheduleDailySets(
  db: Database,
  dates: readonly string[],
  [first, second, third]: readonly [string, string, string],
): Promise<void> {
  if (dates.length === 0) return;
  await db
    .insert(dailySets)
    .values(
      dates.map((date) => ({
        date,
        firstQuestionId: first,
        secondQuestionId: second,
        thirdQuestionId: third,
      })),
    )
    .onDuplicateKeyUpdate({ set: { date: sql`${dailySets.date}` } });
}

/** The calendar dates from `daysBefore` days before a UTC instant to `daysAfter` days after it. */
export function datesAround(
  instant: Date,
  daysBefore: number,
  daysAfter: number,
): string[] {
  const day = 24 * 60 * 60 * 1000;
  const dates: string[] = [];
  for (let offset = -daysBefore; offset <= daysAfter; offset += 1) {
    dates.push(
      new Date(instant.getTime() + offset * day).toISOString().slice(0, 10),
    );
  }
  return dates;
}
