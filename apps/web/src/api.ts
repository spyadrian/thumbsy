import {
  currentQuestionPath,
  estimateError,
  estimatePath,
  questionResponse,
  revealResponse,
  type EstimateError,
  type QuestionResponse,
  type RevealResponse,
} from '@thumbsy/contract';

export async function fetchQuestion(
  signal: AbortSignal,
): Promise<QuestionResponse> {
  const response = await fetch(currentQuestionPath, { signal });
  if (!response.ok) {
    throw new Error(`The server answered ${response.status}`);
  }
  return questionResponse.parse(await response.json());
}

export type EstimateResult =
  | { ok: true; reveal: RevealResponse }
  | { ok: false; error: EstimateError['error'] };

export async function sendEstimate(
  questionId: string,
  playerId: string,
  estimate: number,
): Promise<EstimateResult> {
  const response = await fetch(estimatePath(questionId), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ playerId, estimate }),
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
