import type {
  DailySetQuestion,
  DailySetResponse,
  QuestionResponse,
  RevealResponse,
} from '@thumbsy/contract';
import { groupThousands, parseEstimate } from '@thumbsy/core';
import { useEffect, useState, type FormEvent } from 'react';
import {
  fetchDailySet,
  sendEstimate,
  type DailySetResult,
  type EstimateResult,
} from './api';
import { localDate } from './localDate';
import { playerId } from './playerId';

type Page =
  | { state: 'loading' }
  | { state: 'ready'; dailySet: DailySetResponse }
  | {
      state: 'unavailable';
      reason: Extract<DailySetResult, { ok: false }>['error'];
    }
  | { state: 'failed' };

const unavailable: Record<
  Extract<Page, { state: 'unavailable' }>['reason'],
  string
> = {
  'not-today':
    "This device's date does not match today's date anywhere on Earth. Check its clock.",
  'no-daily-set': 'There is no Daily Set for today yet. Come back later.',
  'invalid-date': "This device's date could not be read. Check its clock.",
  'invalid-player': 'This device could not be recognised. Reload the page.',
};

/** The Daily Set of the Player's local date, resumed where they left it. Unstyled. */
export function App() {
  const [page, setPage] = useState<Page>({ state: 'loading' });

  useEffect(() => {
    const controller = new AbortController();
    fetchDailySet(localDate(), playerId(), controller.signal).then(
      (result) =>
        setPage(
          result.ok
            ? { state: 'ready', dailySet: result.dailySet }
            : { state: 'unavailable', reason: result.error },
        ),
      () => {
        if (!controller.signal.aborted) setPage({ state: 'failed' });
      },
    );
    return () => controller.abort();
  }, []);

  return (
    <main>
      <h1>Thumbsy</h1>
      {page.state === 'loading' && <p>Loading today's Daily Set…</p>}
      {page.state === 'ready' && <DailySet dailySet={page.dailySet} />}
      {page.state === 'unavailable' && <p>{unavailable[page.reason]}</p>}
      {page.state === 'failed' && <p>The server could not be reached.</p>}
    </main>
  );
}

/** Index of the first question without an Estimate, if any. */
function firstUnanswered(questions: readonly DailySetQuestion[]) {
  const index = questions.findIndex((question) => !question.reveal);
  return index === -1 ? undefined : index;
}

function DailySet({ dailySet }: { dailySet: DailySetResponse }) {
  const [questions, setQuestions] = useState(dailySet.questions);
  const [shown, setShown] = useState(() => firstUnanswered(questions));
  const question = shown === undefined ? undefined : questions[shown];

  if (
    shown === undefined ||
    !question ||
    firstUnanswered(questions) === undefined
  ) {
    return <Completed dailySet={{ ...dailySet, questions }} />;
  }

  function revealed(reveal: RevealResponse) {
    setQuestions((current) =>
      current.map((other, index) =>
        index === shown ? { ...other, reveal } : other,
      ),
    );
  }

  return (
    <>
      {dailySet.fromArchive && <p>From the archive</p>}
      <p>
        Question {shown + 1} of {questions.length}
      </p>
      <Question
        key={question.id}
        date={dailySet.date}
        question={question}
        onRevealed={revealed}
      />
      {question.reveal && (
        <button
          type="button"
          onClick={() => setShown(firstUnanswered(questions))}
        >
          Next question
        </button>
      )}
    </>
  );
}

function Completed({ dailySet }: { dailySet: DailySetResponse }) {
  return (
    <>
      <p>
        You have played today's Daily Set. Come back tomorrow for the next one.
      </p>
      {dailySet.fromArchive && <p>From the archive</p>}
      <ol>
        {dailySet.questions.map(
          (question) =>
            question.reveal && (
              <li key={question.id}>
                <Reveal question={question} reveal={question.reveal} />
              </li>
            ),
        )}
      </ol>
    </>
  );
}

type Refusal = Extract<EstimateResult, { ok: false }>['error'];

const refusals: Record<Refusal, string> = {
  'already-estimated': 'You have already sent an Estimate for this question.',
  'invalid-estimate': 'An Estimate must be a whole number of at least 1.',
  'invalid-player': 'This device could not be recognised. Reload the page.',
  'invalid-date': "This device's date could not be read. Check its clock.",
  'not-today': 'This Daily Set has ended everywhere on Earth. Reload the page.',
  'unknown-question': 'This question no longer exists.',
};

type Sending =
  | { state: 'idle' }
  | { state: 'sending' }
  | { state: 'revealed'; reveal: RevealResponse }
  | { state: 'refused'; refusal: Refusal }
  | { state: 'failed' };

function Question({
  date,
  question,
  onRevealed,
}: {
  date: string;
  question: QuestionResponse;
  onRevealed: (reveal: RevealResponse) => void;
}) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState<Sending>({ state: 'idle' });
  const estimate = parseEstimate(text);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (estimate === undefined || sending.state === 'sending') return;
    setSending({ state: 'sending' });
    try {
      const result = await sendEstimate(
        question.id,
        playerId(),
        date,
        estimate,
      );
      setSending(
        result.ok
          ? { state: 'revealed', reveal: result.reveal }
          : { state: 'refused', refusal: result.error },
      );
      if (result.ok) onRevealed(result.reveal);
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
