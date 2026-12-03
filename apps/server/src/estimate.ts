import {
  estimateRequest,
  type EstimateError,
  type RevealResponse,
} from '@thumbsy/contract';
import { isTodaySomewhere } from '@thumbsy/core';
import { eq } from 'drizzle-orm';
import { findDailySet } from './dailySet';
import type { Database } from './database';
import { revealQuestion } from './reveal';
import { estimates, questions } from './schema';

type RefusalStatus = 400 | 404 | 409;

export type EstimateOutcome =
  | { ok: true; reveal: RevealResponse }
  | { ok: false; status: RefusalStatus; error: EstimateError };

/**
 * Records a Player's one Estimate for a question of the Daily Set of a date,
 * while that date is today somewhere on Earth, and reveals the result.
 */
export async function recordEstimate(
  db: Database,
  now: Date,
  questionId: string,
  body: unknown,
): Promise<EstimateOutcome> {
  const request = estimateRequest.safeParse(body);
  if (!request.success) {
    const wrong = new Set(request.error.issues.map((issue) => issue.path[0]));
    if (wrong.has('playerId')) return refuse(400, 'invalid-player');
    if (wrong.has('date')) return refuse(400, 'invalid-date');
    return refuse(400, 'invalid-estimate');
  }
  const { playerId, date, estimate } = request.data;

  if (!isTodaySomewhere(date, now)) {
    return refuse(409, 'not-today');
  }
  const dailySet = await findDailySet(db, date);
  if (!dailySet?.questionIds.includes(questionId)) {
    return refuse(404, 'unknown-question');
  }

  const [question] = await db
    .select({
      trueAnswer: questions.trueAnswer,
      sources: questions.sources,
      breakdown: questions.breakdown,
      corrected: questions.corrected,
    })
    .from(questions)
    .where(eq(questions.id, questionId));
  if (!question) {
    return refuse(404, 'unknown-question');
  }

  try {
    await db
      .insert(estimates)
      .values({ playerId, questionId, dailySetDate: date, value: estimate });
  } catch (error) {
    if (isDuplicateEntry(error)) {
      return refuse(409, 'already-estimated');
    }
    throw error;
  }

  return { ok: true, reveal: revealQuestion(question, estimate) };
}

function refuse(
  status: RefusalStatus,
  error: EstimateError['error'],
): EstimateOutcome {
  return { ok: false, status, error: { error } };
}

/** MariaDB reports a broken unique index as ER_DUP_ENTRY; Drizzle wraps it. */
function isDuplicateEntry(error: unknown): boolean {
  for (let cause = error; cause instanceof Error; cause = cause.cause) {
    if ((cause as { code?: unknown }).code === 'ER_DUP_ENTRY') return true;
  }
  return false;
}
