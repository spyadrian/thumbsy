import { z } from 'zod';
import { calendarDate } from './calendarDate';

/**
 * Maintainer operations on the schedule of Daily Sets. Needs the admin secret.
 * GET lists the upcoming Daily Sets; POST draws Daily Sets for the dates not
 * scheduled yet, as far ahead as the stock of unused questions allows.
 */
export const schedulePath = '/api/admin/schedule';

/** Route pattern for swapping one question of a future Daily Set. */
export const swapRoute = '/api/admin/schedule/:date/swap';

export function swapPath(date: string): string {
  return swapRoute.replace(':date', encodeURIComponent(date));
}

/** A question as the maintainer sees it in the schedule. */
export const scheduledQuestion = z.object({
  id: z.string(),
  wording: z.string(),
});

export type ScheduledQuestion = z.infer<typeof scheduledQuestion>;

/** The Daily Set of a date, as the maintainer sees it. */
export const scheduledDailySet = z.object({
  date: calendarDate,
  /** A rerun of an older Daily Set, served when the stock ran out. */
  fromArchive: z.boolean(),
  /** Its date has started somewhere on Earth, so Players may have played it and it can no longer change. */
  started: z.boolean(),
  questions: z.array(scheduledQuestion).length(3),
});

export type ScheduledDailySet = z.infer<typeof scheduledDailySet>;

const count = z.number().int().nonnegative();

/** The Daily Sets of every date still today somewhere or later, oldest first, and the stock left. */
export const scheduleResponse = z.object({
  dailySets: z.array(scheduledDailySet),
  /**
   * Consecutive dates with a Daily Set, counted from the first date that has
   * not started anywhere on Earth and stopping at the first date without
   * one: how many days the schedule lasts.
   */
  daysScheduled: count,
  /** Published questions no Daily Set uses yet. */
  unusedQuestions: count,
});

export type ScheduleResponse = z.infer<typeof scheduleResponse>;

/** The Daily Sets a draw added, oldest first. */
export const drawResponse = z.object({
  drawn: z.array(scheduledDailySet),
});

export type DrawResponse = z.infer<typeof drawResponse>;

/**
 * Swaps the question at a position of a future Daily Set for an unused one:
 * the one named, or one drawn at random. The question swapped out goes back
 * to the stock.
 */
export const swapRequest = z.object({
  position: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  questionId: z.string().min(1).optional(),
});

export type SwapRequest = z.infer<typeof swapRequest>;

export const swapError = z.object({
  error: z.enum([
    'invalid-date',
    'invalid-swap',
    'no-daily-set',
    /** Its date has started somewhere on Earth: Players may have played it. */
    'daily-set-started',
    /** The question named does not exist or a Daily Set already uses it. */
    'question-not-available',
    /** No question was named and none is left unused. */
    'no-unused-question',
  ]),
});

export type SwapError = z.infer<typeof swapError>;
