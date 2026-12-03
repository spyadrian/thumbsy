import { calendarDate } from '@thumbsy/contract';

/** A refused request: the HTTP status and the error code sent back. */
export interface Refusal<Code extends string, Status extends number> {
  ok: false;
  status: Status;
  error: { error: Code };
}

export function refuse<Code extends string, Status extends number>(
  status: Status,
  error: Code,
): Refusal<Code, Status> {
  return { ok: false, status, error: { error } };
}

/** The query schema of a Player's request, as the contract declares it. */
interface PlayerQuery {
  safeParse(
    query: unknown,
  ): { success: true; data: { playerId: string } } | { success: false };
}

/**
 * Checks the date of a Player's request on a Daily Set and the Player
 * identifier of its query, in that order.
 */
export function readPlayerRequest(
  date: string,
  query: unknown,
  schema: PlayerQuery,
):
  | { ok: true; playerId: string }
  | Refusal<'invalid-date' | 'invalid-player', 400> {
  if (!calendarDate.safeParse(date).success) {
    return refuse(400, 'invalid-date');
  }
  const request = schema.safeParse(query);
  if (!request.success) {
    return refuse(400, 'invalid-player');
  }
  return { ok: true, playerId: request.data.playerId };
}
