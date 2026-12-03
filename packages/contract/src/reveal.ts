import { z } from 'zod';
import { breakdown, positiveQuantity, source } from './question';

/**
 * Everything a Player learns about a question once their Estimate is
 * recorded, and never before: the Miss Factor, the True Answer with its
 * Sources and the Breakdown. Any operation that returns an answered
 * question returns this shape.
 */
export const reveal = z.object({
  estimate: positiveQuantity,
  trueAnswer: positiveQuantity,
  missFactor: z.number().min(1),
  direction: z.enum(['too high', 'too low', 'exact']),
  sources: z.array(source).min(1),
  breakdown,
  /**
   * The True Answer, Sources or Breakdown changed after the question was
   * first published; results follow the corrected values.
   */
  corrected: z.boolean(),
});

export type Reveal = z.infer<typeof reveal>;
