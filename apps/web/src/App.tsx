import type { QuestionResponse, RevealResponse } from '@thumbsy/contract';
import { groupThousands, parseEstimate } from '@thumbsy/core';
import { useEffect, useState, type FormEvent } from 'react';
import { fetchQuestion, sendEstimate, type EstimateResult } from './api';
import { playerId } from './playerId';

type Page =
  | { state: 'loading' }
  | { state: 'ready'; question: QuestionResponse }
  | { state: 'failed' };

/** The first journey: one question, one Estimate, the result. Unstyled. */
export function App() {
  const [page, setPage] = useState<Page>({ state: 'loading' });

  useEffect(() => {
    const controller = new AbortController();
    fetchQuestion(controller.signal).then(
      (question) => setPage({ state: 'ready', question }),
      () => {
        if (!controller.signal.aborted) setPage({ state: 'failed' });
      },
    );
    return () => controller.abort();
  }, []);

  return (
    <main>
      <h1>Thumbsy</h1>
      {page.state === 'loading' && <p>Loading the question…</p>}
      {page.state === 'ready' && <Question question={page.question} />}
      {page.state === 'failed' && <p>The server could not be reached.</p>}
    </main>
  );
}

type Refusal = Extract<EstimateResult, { ok: false }>['error'];

const refusals: Record<Refusal, string> = {
  'already-estimated': 'You have already sent an Estimate for this question.',
  'invalid-estimate': 'An Estimate must be a whole number of at least 1.',
  'invalid-player': 'This device could not be recognised. Reload the page.',
  'unknown-question': 'This question no longer exists.',
};

type Sending =
  | { state: 'idle' }
  | { state: 'sending' }
  | { state: 'revealed'; reveal: RevealResponse }
  | { state: 'refused'; refusal: Refusal }
  | { state: 'failed' };

function Question({ question }: { question: QuestionResponse }) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState<Sending>({ state: 'idle' });
  const estimate = parseEstimate(text);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (estimate === undefined || sending.state === 'sending') return;
    setSending({ state: 'sending' });
    try {
      const result = await sendEstimate(question.id, playerId(), estimate);
      setSending(
        result.ok
          ? { state: 'revealed', reveal: result.reveal }
          : { state: 'refused', refusal: result.error },
      );
    } catch {
      setSending({ state: 'failed' });
    }
  }

  if (sending.state === 'revealed') {
    return <Reveal question={question} reveal={sending.reveal} />;
  }

  return (
    <>
      <p>
        How big is it? Type your Estimate as a whole number. You get one
        Estimate per question.
      </p>
      <p>{question.wording}</p>
      <form onSubmit={(event) => void submit(event)}>
        <label>
          Your Estimate, in {question.unit}{' '}
          <input
            inputMode="numeric"
            autoComplete="off"
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
        </label>{' '}
        <button
          type="submit"
          disabled={estimate === undefined || sending.state === 'sending'}
        >
          Send
        </button>
      </form>
      {sending.state === 'failed' && (
        <p>The server could not be reached. Try again.</p>
      )}
      {sending.state === 'refused' && <p>{refusals[sending.refusal]}</p>}
    </>
  );
}

function Reveal({
  question,
  reveal,
}: {
  question: QuestionResponse;
  reveal: RevealResponse;
}) {
  return (
    <>
      <p>{question.wording}</p>
      <p>
        Your Estimate: {groupThousands(reveal.estimate)} {question.unit}
      </p>
      <p>
        {formatFactor(reveal.missFactor)}× {reveal.direction}
      </p>
      <p>
        True Answer: {groupThousands(reveal.trueAnswer)} {question.unit}
      </p>
    </>
  );
}

// Display rounding moves to core with the full reveal (ticket 06).
function formatFactor(factor: number): string {
  return factor.toLocaleString('en', { maximumFractionDigits: 1 });
}
