import {
  calendarDate,
  dailySetQuery,
  type DailySetError,
  type DailySetQuestion,
  type DailySetResponse,
  type RevealResponse,
} from '@thumbsy/contract';
import { isTodaySomewhere, missFactor } from '@thumbsy/core';
import { and, eq, inArray } from 'drizzle-orm';
import type { Database } from './database';
import { dailySets, estimates, questions } from './schema';

type RefusalStatus = 400 | 404;

export type DailySetOutcome =
  | { ok: true; dailySet: DailySetResponse }
  | { ok: false; status: RefusalStatus; error: DailySetError };

/**
 * The Daily Set of a Player's local date, served only while that date is
 * today somewhere on Earth, with the reveal of each question the Player has
 * already estimated and nothing more of the others.
 */
export async function readDailySet(
  db: Database,
  now: Date,
  date: string,
  query: unknown,
): Promise<DailySetOutcome> {
  if (!calendarDate.safeParse(date).success) {
    return refuse(400, 'invalid-date');
  }
  const request = dailySetQuery.safeParse(query);
  if (!request.success) {
    return refuse(400, 'invalid-player');
  }
  if (!isTodaySomewhere(date, now)) {
    return refuse(404, 'not-today');
  }
  const dailySet = await findDailySet(db, date);
  if (!dailySet) {
    return refuse(404, 'no-daily-set');
  }

  const [stored, estimated] = await Promise.all([
    db
      .select()
      .from(questions)
      .where(inArray(questions.id, dailySet.questionIds)),
    db
      .select({ questionId: estimates.questionId, value: estimates.value })
      .from(estimates)
      .where(
        and(
          eq(estimates.playerId, request.data.playerId),
          eq(estimates.dailySetDate, date),
        ),
      ),
  ]);
  const estimateOf = new Map(
    estimated.map((row) => [row.questionId, row.value]),
  );

  const played = dailySet.questionIds.map((questionId): DailySetQuestion => {
    const question = stored.find((row) => row.id === questionId);
    if (!question) {
      throw new Error(`The Daily Set of ${date} names a missing question`);
    }
    const shown = {
      id: question.id,
      wording: question.wording,
      unit: question.unit,
    };
    const estimate = estimateOf.get(questionId);
    return estimate === undefined
      ? shown
      : { ...shown, reveal: revealOf(estimate, question.trueAnswer) };
  });

  return {
    ok: true,
    dailySet: { date, fromArchive: dailySet.fromArchive, questions: played },
  };
}

export interface StoredDailySet {
  questionIds: [string, string, string];
  fromArchive: boolean;
}

/** The Daily Set stored for a date, if any. */
export async function findDailySet(
  db: Database,
  date: string,
): Promise<StoredDailySet | undefined> {
  const [row] = await db
    .select()
    .from(dailySets)
    .where(eq(dailySets.date, date));
  return (
    row && {
      questionIds: [
        row.firstQuestionId,
        row.secondQuestionId,
        row.thirdQuestionId,
      ],
      fromArchive: row.fromArchive,
    }
  );
}

/** What the Player learns once their Estimate for a question is recorded. */
export function revealOf(estimate: number, trueAnswer: number): RevealResponse {
  const miss = missFactor(estimate, trueAnswer);
  return {
    estimate,
    trueAnswer,
    missFactor: miss.factor,
    direction: miss.direction,
  };
}

function refuse(
  status: RefusalStatus,
  error: DailySetError['error'],
): DailySetOutcome {
  return { ok: false, status, error: { error } };
}
