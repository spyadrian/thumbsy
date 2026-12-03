import { z } from 'zod';
import { revealResponse } from './estimate';
import { calendarDate } from './calendarDate';
import { questionResponse } from './question';

/** Route pattern for the Daily Set of a date and a Player's state in it. */
export const dailySetRoute = '/api/daily-sets/:date';

/** The query of a Daily Set request: whose state to restore. */
export const dailySetQuery = z.object({
  /** The anonymous Player identifier generated on the device. */
  playerId: z.uuid(),
});

export type DailySetQuery = z.infer<typeof dailySetQuery>;

export function dailySetPath(date: string, playerId: string): string {
  const path = dailySetRoute.replace(':date', encodeURIComponent(date));
  const query: DailySetQuery = { playerId };
  return `${path}?playerId=${encodeURIComponent(query.playerId)}`;
}

/** A question of the Daily Set, with its reveal once the Player's Estimate is recorded. */
export const dailySetQuestion = questionResponse.extend({
  reveal: revealResponse.optional(),
});

export type DailySetQuestion = z.infer<typeof dailySetQuestion>;

/** The three questions of a date, in order, with what the Player has answered. */
export const dailySetResponse = z.object({
  date: calendarDate,
  /** A rerun of an older Daily Set (ticket 13). */
  fromArchive: z.boolean(),
  questions: z.array(dailySetQuestion).length(3),
});

export type DailySetResponse = z.infer<typeof dailySetResponse>;

export const dailySetError = z.object({
  error: z.enum([
    'invalid-date',
    'invalid-player',
    /** The date is not today anywhere on Earth at this instant. */
    'not-today',
    'no-daily-set',
  ]),
});

export type DailySetError = z.infer<typeof dailySetError>;
