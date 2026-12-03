import { z } from 'zod';
import { calendarDate } from './calendarDate';
import { positiveQuantity } from './question';

/** Route pattern for sending an Estimate, as the server declares it. */
export const estimateRoute = '/api/questions/:questionId/estimates';

export function estimatePath(questionId: string): string {
  return estimateRoute.replace(':questionId', encodeURIComponent(questionId));
}

export const estimateRequest = z.object({
  /** The anonymous Player identifier generated on the device. */
  playerId: z.uuid(),
  /** The date of the Daily Set the question is played in. */
  date: calendarDate,
  estimate: positiveQuantity,
});

export type EstimateRequest = z.infer<typeof estimateRequest>;

/** The answer to an Estimate: the first time the True Answer is sent. */
export const revealResponse = z.object({
  estimate: positiveQuantity,
  trueAnswer: positiveQuantity,
  missFactor: z.number().min(1),
  direction: z.enum(['too high', 'too low', 'exact']),
});

export type RevealResponse = z.infer<typeof revealResponse>;

export const estimateError = z.object({
  error: z.enum([
    'invalid-estimate',
    'invalid-player',
    'invalid-date',
    /** The date is not today anywhere on Earth at this instant. */
    'not-today',
    /** No such question in the Daily Set of that date. */
    'unknown-question',
    'already-estimated',
  ]),
});

export type EstimateError = z.infer<typeof estimateError>;
