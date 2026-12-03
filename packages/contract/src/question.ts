import { z } from 'zod';

/** An Estimate or a True Answer: an integer of at least 1. */
export const positiveQuantity = z.int().min(1);

/**
 * A question file of the sample data. Ticket 10 extends it with the Frame,
 * the Sources and the Breakdown.
 */
export const questionFile = z.object({
  id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'a lowercase slug'),
  wording: z.string().min(1),
  unit: z.string().min(1),
  trueAnswer: positiveQuantity,
});

export type QuestionFile = z.infer<typeof questionFile>;

/** The question shown to the Player. */
export const currentQuestionPath = '/api/question';

/** What the Player sees before sending an Estimate: never the True Answer. */
export const questionResponse = z.object({
  id: z.string().min(1),
  wording: z.string().min(1),
  unit: z.string().min(1),
});

export type QuestionResponse = z.infer<typeof questionResponse>;
