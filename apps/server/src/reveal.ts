import type { Reveal } from '@thumbsy/contract';
import { missFactor } from '@thumbsy/core';
import type { questions } from './schema';

type RevealedColumns = Pick<
  typeof questions.$inferSelect,
  'trueAnswer' | 'sources' | 'breakdown' | 'corrected'
>;

/**
 * Builds the reveal of a question for a recorded Estimate. Only call it once
 * the Estimate is stored: the True Answer, Sources and Breakdown are never
 * sent before.
 */
export function revealQuestion(
  question: RevealedColumns,
  estimate: number,
): Reveal {
  const miss = missFactor(estimate, question.trueAnswer);
  return {
    estimate,
    trueAnswer: question.trueAnswer,
    missFactor: miss.factor,
    direction: miss.direction,
    sources: question.sources,
    breakdown: question.breakdown,
    corrected: question.corrected,
  };
}
