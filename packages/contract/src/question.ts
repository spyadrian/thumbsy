import { z } from 'zod';

/** An Estimate or a True Answer: an integer of at least 1. */
export const positiveQuantity = z.int().min(1);

/** A publication the True Answer is taken from, linked for the Player. */
export const source = z.object({
  title: z.string().min(1),
  url: z.url({ protocol: /^https?$/ }),
});

export type Source = z.infer<typeof source>;

/** One easy-to-guess quantity of a Breakdown. */
export const factor = z.object({
  label: z.string().min(1),
  value: z.number().positive().finite(),
  unit: z.string().min(1),
  /** Whether the running result is multiplied or divided by this Factor. */
  operation: z.enum(['multiply', 'divide']),
});

export type Factor = z.infer<typeof factor>;

/** One decomposition of the True Answer into 2 to 5 Factors, combined in order. */
export const breakdown = z.object({
  factors: z
    .array(factor)
    .min(2)
    .max(5)
    .refine((factors) => factors[0]?.operation === 'multiply', {
      message: 'the first Factor starts the calculation: multiply',
    }),
  /**
   * For an informal unit, the dimension of the object it names, such as
   * "A Brimwater bathtub holds 180 litres." Shown only in the Breakdown.
   */
  dimension: z.string().min(1).optional(),
});

export type Breakdown = z.infer<typeof breakdown>;

/**
 * A question file of the sample data. Ticket 10 completes the format with
 * the Frame and the blocking criteria.
 */
export const questionFile = z.object({
  id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'a lowercase slug'),
  wording: z.string().min(1),
  unit: z.string().min(1),
  trueAnswer: positiveQuantity,
  sources: z.array(source).min(1),
  breakdown,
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
