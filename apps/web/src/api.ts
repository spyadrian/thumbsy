import {
  dailySetError,
  dailySetPath,
  dailySetResponse,
  estimateError,
  estimatePath,
  revealResponse,
  type DailySetError,
  type DailySetResponse,
  type EstimateError,
  type RevealResponse,
} from '@thumbsy/contract';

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
  const body: unknown = await response.json();
  if (response.ok) {
    return { ok: true, dailySet: dailySetResponse.parse(body) };
  }
  const refusal = dailySetError.safeParse(body);
  if (refusal.success) {
    return { ok: false, error: refusal.data.error };
  }
  throw new Error(`The server answered ${response.status}`);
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
  const body: unknown = await response.json();
  if (response.ok) {
    return { ok: true, reveal: revealResponse.parse(body) };
  }
  const refusal = estimateError.safeParse(body);
  if (refusal.success) {
    return { ok: false, error: refusal.data.error };
  }
  throw new Error(`The server answered ${response.status}`);
}
