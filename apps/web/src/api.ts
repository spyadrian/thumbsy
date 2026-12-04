import {
  dailySetError,
  dailySetPath,
  dailySetResponse,
  distributionError,
  distributionPath,
  distributionResponse,
  estimateError,
  estimatePath,
  revealResponse,
  type DailySetError,
  type DailySetResponse,
  type DistributionError,
  type DistributionResponse,
  type EstimateError,
  type RevealResponse,
} from '@thumbsy/contract';

/** Either the answer of a request or the code of a refusal the contract declares. */
type Answer<Value, Code extends string> =
  { ok: true; value: Value } | { ok: false; error: Code };

interface Schema<Value> {
  parse(body: unknown): Value;
  safeParse(body: unknown): { success: true; data: Value } | { success: false };
}

/**
 * Reads a response against the contract: its answer when successful, its
 * refusal code when the contract declares it, and throws otherwise.
 */
async function readResponse<Value, Code extends string>(
  response: Response,
  answer: Schema<Value>,
  refusal: Schema<{ error: Code }>,
): Promise<Answer<Value, Code>> {
  const body: unknown = await response.json();
  if (response.ok) {
    return { ok: true, value: answer.parse(body) };
  }
  const refused = refusal.safeParse(body);
  if (refused.success) {
    return { ok: false, error: refused.data.error };
  }
  throw new Error(`The server answered ${response.status}`);
}

export type DailySetResult =
  | { ok: true; dailySet: DailySetResponse }
  | { ok: false; error: DailySetError['error'] };

/** The Daily Set of the Player's local date, with what they have already answered. */
export async function fetchDailySet(
  date: string,
  playerId: string,
  signal: AbortSignal,
): Promise<DailySetResult> {
  const response = await fetch(dailySetPath(date, playerId), { signal });
  const answer = await readResponse(response, dailySetResponse, dailySetError);
  return answer.ok ? { ok: true, dailySet: answer.value } : answer;
}

export type EstimateResult =
  | { ok: true; reveal: RevealResponse }
  | { ok: false; error: EstimateError['error'] };

export async function sendEstimate(
  questionId: string,
  playerId: string,
  date: string,
  estimate: number,
): Promise<EstimateResult> {
  const response = await fetch(estimatePath(questionId), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ playerId, date, estimate }),
  });
  const answer = await readResponse(response, revealResponse, estimateError);
  return answer.ok ? { ok: true, reveal: answer.value } : answer;
}

export type DistributionResult =
  | { ok: true; distribution: DistributionResponse }
  | { ok: false; error: DistributionError['error'] };

/** Where the Player's Estimate sits among everyone's, as fresh as the server's cache. */
export async function fetchDistribution(
  date: string,
  questionId: string,
  playerId: string,
  signal: AbortSignal,
): Promise<DistributionResult> {
  const response = await fetch(distributionPath(date, questionId, playerId), {
    signal,
  });
  const answer = await readResponse(
    response,
    distributionResponse,
    distributionError,
  );
  return answer.ok ? { ok: true, distribution: answer.value } : answer;
}
