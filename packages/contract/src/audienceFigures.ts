import { z } from 'zod';
import { calendarDate } from './calendarDate';

/** Maintainer operation: audience figures per calendar date, from stored Estimates only. */
export const audienceFiguresPath = '/api/admin/audience-figures';

const playerCount = z.number().int().nonnegative();

/** How many Players played a Daily Set date, finished it, and came back the next date. */
export const dateFigures = z.object({
  date: calendarDate,
  /** Players who sent at least one Estimate for the date's Daily Set. */
  playersWithAnEstimate: playerCount,
  /** Players who sent an Estimate for all three questions of the date's Daily Set. */
  playersWhoCompleted: playerCount,
  /** Players of this date who also sent at least one Estimate on the next date. */
  playersWhoCameBack: playerCount,
});

export type DateFigures = z.infer<typeof dateFigures>;

/** The figures of every date that has at least one Estimate, oldest first. */
export const audienceFiguresResponse = z.object({
  dates: z.array(dateFigures),
});

export type AudienceFiguresResponse = z.infer<typeof audienceFiguresResponse>;

/** The answer to a maintainer request without the right admin secret. */
export const adminError = z.object({ error: z.literal('unauthorized') });

export type AdminError = z.infer<typeof adminError>;
