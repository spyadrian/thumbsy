import type {
  Breakdown,
  DistributionResponse,
  Reveal as RevealShape,
} from '@thumbsy/contract';
import {
  combineFactors,
  distributionBands,
  formatFactorValue,
  formatMissFactor,
  groupThousands,
} from '@thumbsy/core';
import { useEffect, useState } from 'react';
import { fetchDistribution } from './api';
import { playerId } from './playerId';

interface RevealProps {
  /** The date of the Daily Set the question was played in. */
  date: string;
  /** The question as the Player saw it before answering. */
  question: { id: string; wording: string; unit: string };
  reveal: RevealShape;
}

/**
 * The full reveal of an answered question, in order: Miss Factor, True Answer
 * with its Sources, Distribution, Breakdown, after a mention when the
 * question was corrected. Unstyled.
 */
export function Reveal({ date, question, reveal }: RevealProps) {
  return (
    <article>
      <p>{question.wording}</p>
      {reveal.corrected && (
        <p>
          Corrected: this question was fixed after it was published, and your
          result follows the fix.
        </p>
      )}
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
      <DistributionSection date={date} questionId={question.id} />
      <BreakdownSection
        breakdown={reveal.breakdown}
        trueAnswer={reveal.trueAnswer}
        unit={question.unit}
      />
    </article>
  );
}

type Loading =
  | { state: 'loading' }
  | { state: 'loaded'; distribution: DistributionResponse }
  | { state: 'failed' };

/**
 * Where the Player's Estimate sits among everyone's for this question today,
 * fetched each time the reveal is shown so that a later visit sees fresher
 * data.
 */
function DistributionSection({
  date,
  questionId,
}: {
  date: string;
  questionId: string;
}) {
  const [loading, setLoading] = useState<Loading>({ state: 'loading' });

  useEffect(() => {
    const controller = new AbortController();
    fetchDistribution(date, questionId, playerId(), controller.signal).then(
      (result) =>
        setLoading(
          result.ok
            ? { state: 'loaded', distribution: result.distribution }
            : { state: 'failed' },
        ),
      () => {
        if (!controller.signal.aborted) setLoading({ state: 'failed' });
      },
    );
    return () => controller.abort();
  }, [date, questionId]);

  return (
    <section>
      <h2>Distribution</h2>
      {loading.state === 'loading' && <p>Loading the Distribution…</p>}
      {loading.state === 'failed' && (
        <p>The Distribution could not be loaded.</p>
      )}
      {loading.state === 'loaded' && (
        <DistributionChart distribution={loading.distribution} />
      )}
    </section>
  );
}

function DistributionChart({
  distribution,
}: {
  distribution: DistributionResponse;
}) {
  if (distribution.state === 'too-few') {
    return <p>You're among the first today.</p>;
  }
  const tallest = Math.max(1, ...distribution.counts);
  return (
    <>
      <p>Closer than {distribution.closerThanPercent}% of players</p>
      <ol aria-label="Estimates by Miss Factor, from too low to too high">
        {distributionBands.map((band, index) => {
          const count = distribution.counts[index] ?? 0;
          const yours = index === distribution.playerBand;
          return (
            <li key={band.label} aria-current={yours ? 'true' : undefined}>
              {yours ? <strong>{band.label} (you)</strong> : band.label}{' '}
              <meter min={0} max={tallest} value={count} /> {count}
            </li>
          );
        })}
      </ol>
      <p>
        {groupThousands(distribution.estimateCount)} Estimates so far today.
      </p>
    </>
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
