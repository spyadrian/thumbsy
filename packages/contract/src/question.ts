import { combineFactors } from '@thumbsy/core';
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

/** One decomposition of the True Answer into 1 to 5 Factors, combined in order. */
export const breakdown = z.object({
  factors: z
    .array(factor)
    .min(1)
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
 * The place and period of the Frame. With the unit, they make the question
 * unambiguous: "in Switzerland", "in 2025". The wording states them too.
 */
export const frame = z.object({
  place: z.string().trim().min(1),
  period: z.string().trim().min(1),
});

export type Frame = z.infer<typeof frame>;

/**
 * How far the combined Factors of a Breakdown may land from the True Answer,
 * as a Miss Factor: rounded Factors rarely hit a published figure exactly,
 * but a Breakdown further off than this does not decompose the True Answer.
 */
export const breakdownTolerance = 1.5;

/**
 * One Estimation Question, as the maintainer writes it in a file and
 * publishes it. The schema checks every blocking criterion: a Frame, a True
 * Answer from at least one Source, and a Breakdown of 1 to 5 Factors that
 * reaches the True Answer.
 */
export const questionFile = z
  .object({
    id: z
      .string()
      .max(100)
      .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'a lowercase slug'),
    wording: z.string().trim().min(1),
    frame,
    unit: z.string().trim().min(1).max(100),
    trueAnswer: positiveQuantity,
    sources: z.array(source).min(1),
    breakdown,
  })
  .superRefine((question, context) => {
    const combined = combineFactors(question.breakdown.factors);
    const miss = Math.max(
      combined / question.trueAnswer,
      question.trueAnswer / combined,
    );
    if (!(miss <= breakdownTolerance)) {
      context.addIssue({
        code: 'custom',
        path: ['breakdown', 'factors'],
        message: `the Factors combine to ${combined}, more than ${breakdownTolerance} times away from the True Answer ${question.trueAnswer}`,
      });
    }
  });

export type QuestionFile = z.infer<typeof questionFile>;

/** What the Player sees before sending an Estimate: never the True Answer. */
export const questionResponse = z.object({
  id: z.string().min(1),
  wording: z.string().min(1),
  unit: z.string().min(1),
});

export type QuestionResponse = z.infer<typeof questionResponse>;
