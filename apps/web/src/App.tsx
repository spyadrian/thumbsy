import type {
  DailySetQuestion,
  DailySetResponse,
  QuestionResponse,
  RevealResponse,
} from '@thumbsy/contract';
import { useEffect, useState } from 'react';
import {
  fetchDailySet,
  sendEstimate,
  type DailySetResult,
  type EstimateResult,
} from './api';
import { DailyScore } from './DailyScore';
import { localDate } from './localDate';
import { NumberPad } from './NumberPad';
import { playerId } from './playerId';
import { Reveal } from './Reveal';
import { Streak } from './Streak';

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

/**
 * The questions of the Daily Set one at a time, from the first unanswered.
 * An answered question shows its reveal, which can be reopened all day; only
 * an unanswered one mounts the number pad.
 */
function DailySet({ dailySet }: { dailySet: DailySetResponse }) {
  const [questions, setQuestions] = useState(dailySet.questions);
  const [shown, setShown] = useState(() => firstUnanswered(questions));
  const question = shown === undefined ? undefined : questions[shown];
  const next = firstUnanswered(questions);

  if (shown === undefined || !question || next === undefined) {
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
      {question.reveal ? (
        <>
          <Reveal
            key={question.id}
            date={dailySet.date}
            question={question}
            reveal={question.reveal}
          />
          <button type="button" onClick={() => setShown(next)}>
            Next question
          </button>
        </>
      ) : (
        <Question
          key={question.id}
          date={dailySet.date}
          question={question}
          onRevealed={revealed}
        />
      )}
      <AnsweredToday questions={questions} shown={shown} onReopen={setShown} />
    </>
  );
}

/** Buttons to reopen the reveal of each question answered so far today. */
function AnsweredToday({
  questions,
  shown,
  onReopen,
}: {
  questions: readonly DailySetQuestion[];
  shown: number;
  onReopen: (index: number) => void;
}) {
  if (!questions.some((question) => question.reveal)) return null;
  return (
    <nav aria-label="Today's results">
      <ul>
        {questions.map(
          (question, index) =>
            question.reveal && (
              <li key={question.id}>
                <button
                  type="button"
                  aria-current={index === shown ? 'true' : undefined}
                  onClick={() => onReopen(index)}
                >
                  Reopen question {index + 1}
                </button>
              </li>
            ),
        )}
      </ul>
    </nav>
  );
}

function Completed({ dailySet }: { dailySet: DailySetResponse }) {
  return (
    <>
      <p>
        You have played today's Daily Set. Come back tomorrow for the next one.
      </p>
      <Streak date={dailySet.date} />
      {dailySet.fromArchive && <p>From the archive</p>}
      <DailyScore
        reveals={dailySet.questions.flatMap((question) =>
          question.reveal ? [question.reveal] : [],
        )}
      />
      <ol>
        {dailySet.questions.map(
          (question) =>
            question.reveal && (
              <li key={question.id}>
                <Reveal
                  date={dailySet.date}
                  question={question}
                  reveal={question.reveal}
                />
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
  const [sending, setSending] = useState<Sending>({ state: 'idle' });

  async function submit(estimate: number) {
    if (sending.state === 'sending') return;
    setSending({ state: 'sending' });
    try {
      const result = await sendEstimate(
        question.id,
        playerId(),
        date,
        estimate,
      );
      if (result.ok) onRevealed(result.reveal);
      else setSending({ state: 'refused', refusal: result.error });
    } catch {
      setSending({ state: 'failed' });
    }
  }

  return (
    <>
      <p>
        How big is it? Type your Estimate on the number pad. You get one
        Estimate per question.
      </p>
      <p>{question.wording}</p>
      <NumberPad
        unit={question.unit}
        sending={sending.state === 'sending'}
        onSend={(estimate) => void submit(estimate)}
      />
      {sending.state === 'failed' && (
        <p>The server could not be reached. Try again.</p>
      )}
      {sending.state === 'refused' && <p>{refusals[sending.refusal]}</p>}
    </>
  );
}
