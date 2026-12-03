import type { Reveal } from '@thumbsy/contract';
import { dailyScore, formatMissFactor } from '@thumbsy/core';
import { useId } from 'react';

interface DailyScoreProps {
  /** The reveals of the completed Daily Set, in question order. */
  reveals: readonly Reveal[];
}

/** The Daily Score of a completed Daily Set, with its Miss Factors recalled. Unstyled. */
export function DailyScore({ reveals }: DailyScoreProps) {
  const headingId = useId();
  const score = dailyScore(reveals.map((reveal) => reveal.missFactor));

  return (
    <section aria-labelledby={headingId}>
      <h2 id={headingId}>Daily Score</h2>
      <p>Daily Score: {formatMissFactor(score)}×</p>
      <ol>
        {reveals.map((reveal, index) => (
          <li key={index}>
            Question {index + 1}: {formatMissFactor(reveal.missFactor)}×{' '}
            {reveal.direction}
          </li>
        ))}
      </ol>
    </section>
  );
}
