import {
  dailySetQuery,
  type DailySetError,
  type DailySetQuestion,
  type DailySetResponse,
} from '@thumbsy/contract';
import { isTodaySomewhere } from '@thumbsy/core';
import { and, eq, inArray } from 'drizzle-orm';
import type { Database } from './database';
import { revealQuestion } from './reveal';
import { readPlayerRequest, refuse, type Refusal } from './refusal';
import { dailySets, estimates, questions } from './schema';

export type DailySetOutcome =
  | { ok: true; dailySet: DailySetResponse }
  | Refusal<DailySetError['error'], 400 | 404>;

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
  const request = readPlayerRequest(date, query, dailySetQuery);
  if (!request.ok) return request;
  if (!isTodaySomewhere(date, now)) {
    return refuse(404, 'not-today');
  }
  const dailySet = await findDailySet(db, date);
  if (!dailySet) {
    return refuse(404, 'no-daily-set');
  }

  const [questionRows, playerEstimates] = await Promise.all([
    db
      .select()
      .from(questions)
      .where(inArray(questions.id, dailySet.questionIds)),
    db
      .select({ questionId: estimates.questionId, value: estimates.value })
      .from(estimates)
      .where(
        and(
          eq(estimates.playerId, request.playerId),
          eq(estimates.dailySetDate, date),
        ),
      ),
  ]);
  const estimateOf = new Map(
    playerEstimates.map((row) => [row.questionId, row.value]),
  );

  const questionsForPlayer = dailySet.questionIds.map(
    (questionId): DailySetQuestion => {
      const question = questionRows.find((row) => row.id === questionId);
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
        : { ...shown, reveal: revealQuestion(question, estimate) };
    },
  );

  return {
    ok: true,
    dailySet: {
      date,
      fromArchive: dailySet.fromArchive,
      questions: questionsForPlayer,
    },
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
