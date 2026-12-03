import {
  estimateRequest,
  type EstimateError,
  type QuestionResponse,
  type RevealResponse,
} from '@thumbsy/contract';
import { missFactor } from '@thumbsy/core';
import { asc, eq } from 'drizzle-orm';
import type { Database } from './database';
import { estimates, questions } from './schema';

/** The question every Player sees until Daily Sets exist (ticket 04). */
export async function readCurrentQuestion(
  db: Database,
): Promise<QuestionResponse | undefined> {
  const [question] = await db
    .select({
      id: questions.id,
      wording: questions.wording,
      unit: questions.unit,
    })
    .from(questions)
    .orderBy(asc(questions.id))
    .limit(1);
  return question;
}

export type EstimateOutcome =
  | { ok: true; reveal: RevealResponse }
  | { ok: false; status: 400 | 404 | 409; error: EstimateError };

/** Records a Player's one Estimate for a question and reveals the result. */
export async function recordEstimate(
  db: Database,
  questionId: string,
  body: unknown,
): Promise<EstimateOutcome> {
  const request = estimateRequest.safeParse(body);
  if (!request.success) {
    return refuse(400, 'invalid-estimate');
  }
  const { playerId, estimate } = request.data;

  const [question] = await db
    .select({ trueAnswer: questions.trueAnswer })
    .from(questions)
    .where(eq(questions.id, questionId));
  if (!question) {
    return refuse(404, 'unknown-question');
  }

  try {
    await db
      .insert(estimates)
      .values({ playerId, questionId, value: estimate });
  } catch (error) {
    if (isDuplicateEntry(error)) {
      return refuse(409, 'already-estimated');
    }
    throw error;
  }

  const miss = missFactor(estimate, question.trueAnswer);
  return {
    ok: true,
    reveal: {
      estimate,
      trueAnswer: question.trueAnswer,
      missFactor: miss.factor,
      direction: miss.direction,
    },
  };
}

function refuse(
  status: 400 | 404 | 409,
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
