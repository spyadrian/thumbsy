import {
  estimateRequest,
  type EstimateError,
  type RevealResponse,
} from '@thumbsy/contract';
import { eq } from 'drizzle-orm';
import type { Database } from './database';
import { revealQuestion } from './reveal';
import { estimates, questions } from './schema';

type RefusalStatus = 400 | 404 | 409;

export type EstimateOutcome =
  | { ok: true; reveal: RevealResponse }
  | { ok: false; status: RefusalStatus; error: EstimateError };

/** Records a Player's one Estimate for a question and reveals the result. */
export async function recordEstimate(
  db: Database,
  questionId: string,
  body: unknown,
): Promise<EstimateOutcome> {
  const request = estimateRequest.safeParse(body);
  if (!request.success) {
    const playerIdIsWrong = request.error.issues.some(
      (issue) => issue.path[0] === 'playerId',
    );
    return refuse(400, playerIdIsWrong ? 'invalid-player' : 'invalid-estimate');
  }
  const { playerId, estimate } = request.data;

  const [question] = await db
    .select({
      trueAnswer: questions.trueAnswer,
      sources: questions.sources,
      breakdown: questions.breakdown,
    })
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
