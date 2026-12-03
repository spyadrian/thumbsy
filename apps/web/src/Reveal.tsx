import type { Breakdown, Reveal as RevealShape } from '@thumbsy/contract';
import {
  combineFactors,
  formatFactorValue,
  formatMissFactor,
  groupThousands,
} from '@thumbsy/core';

interface RevealProps {
  /** The question as the Player saw it before answering. */
  question: { wording: string; unit: string };
  reveal: RevealShape;
}

/**
 * The full reveal of an answered question, in order: Miss Factor, True Answer
 * with its Sources, Distribution, Breakdown. Unstyled.
 */
export function Reveal({ question, reveal }: RevealProps) {
  return (
    <article>
      <p>{question.wording}</p>
      <section>
        <h2>Miss Factor</h2>
        <p>
          Your Estimate: {groupThousands(reveal.estimate)} {question.unit}
        </p>
        <p>
          {formatMissFactor(reveal.missFactor)}× {reveal.direction}
        </p>
      </section>
      <section>
        <h2>True Answer</h2>
        <p>
          True Answer: {groupThousands(reveal.trueAnswer)} {question.unit}
        </p>
        <p>Source{reveal.sources.length > 1 ? 's' : ''}:</p>
        <ul>
          {reveal.sources.map((source) => (
            <li key={source.url}>
              <a href={source.url} target="_blank" rel="noreferrer">
                {source.title}
              </a>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h2>Distribution</h2>
        {/* Ticket 08 draws the Distribution here. */}
        <p>Where you sit among other Players will appear here.</p>
      </section>
      <BreakdownSection
        breakdown={reveal.breakdown}
        trueAnswer={reveal.trueAnswer}
        unit={question.unit}
      />
    </article>
  );
}

function BreakdownSection({
  breakdown,
  trueAnswer,
  unit,
}: {
  breakdown: Breakdown;
  trueAnswer: number;
  unit: string;
}) {
  const combined = combineFactors(breakdown.factors);
  const equals = Math.round(combined) === trueAnswer ? '=' : '≈';
  const calculation = breakdown.factors
    .map((factor, index) => {
      const value = formatFactorValue(factor.value);
      if (index === 0) return value;
      return `${factor.operation === 'divide' ? '÷' : '×'} ${value}`;
    })
    .join(' ');

  return (
    <section>
      <h2>Breakdown</h2>
      {breakdown.dimension && <p>{breakdown.dimension}</p>}
      <ol>
        {breakdown.factors.map((factor) => (
          <li key={factor.label}>
            {factor.label}: {formatFactorValue(factor.value)} {factor.unit}
            {factor.operation === 'divide' && ' (divide by it)'}
          </li>
        ))}
      </ol>
      <p>
        {calculation} {equals} {groupThousands(trueAnswer)} {unit}
      </p>
    </section>
  );
}
