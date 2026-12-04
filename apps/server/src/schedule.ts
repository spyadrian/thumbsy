import {
  calendarDate,
  swapRequest,
  type ScheduledDailySet,
  type ScheduleResponse,
  type SwapError,
} from '@thumbsy/contract';
import { datesTodaySomewhere } from '@thumbsy/core';
import { asc, eq, gte, inArray, sql } from 'drizzle-orm';
import type { Database } from './database';
import { refuse, type Refusal } from './refusal';
import { dailySets, questions } from './schema';

/**
 * Draws Daily Sets for the dates not scheduled yet, from the oldest date still
 * today somewhere onwards: three questions no Daily Set uses yet, at random,
 * as far ahead as they last. A date already scheduled is never changed.
 * Returns the Daily Sets drawn, oldest first.
 */
export async function drawDailySets(
  db: Database,
  now: Date,
): Promise<ScheduledDailySet[]> {
  const { oldest } = datesTodaySomewhere(now);
  const drawn = await withScheduleLock(db, async (tx) => {
    const unused = shuffle(await unusedQuestionIds(tx));
    const scheduled = new Set(
      (
        await tx
          .select({ date: dailySets.date })
          .from(dailySets)
          .where(gte(dailySets.date, oldest))
      ).map((row) => row.date),
    );
    const rows = [];
    let date = oldest;
    for (let next = 0; next + 3 <= unused.length; next += 3) {
      while (scheduled.has(date)) date = dayAfter(date);
      rows.push({
        date,
        firstQuestionId: unused[next]!,
        secondQuestionId: unused[next + 1]!,
        thirdQuestionId: unused[next + 2]!,
      });
      date = dayAfter(date);
    }
    if (rows.length > 0) await tx.insert(dailySets).values(rows);
    return rows.map((row) => row.date);
  });
  return readScheduledDailySets(db, now, drawn);
}

/**
 * The upcoming schedule: the Daily Sets of every date still today somewhere
 * or later, how many days it lasts, and the stock of unused questions.
 */
export async function readSchedule(
  db: Database,
  now: Date,
): Promise<ScheduleResponse> {
  const { oldest, newest } = datesTodaySomewhere(now);
  const dates = (
    await db
      .select({ date: dailySets.date })
      .from(dailySets)
      .where(gte(dailySets.date, oldest))
  ).map((row) => row.date);
  const scheduled = new Set(dates);
  let daysScheduled = 0;
  for (
    let date = dayAfter(newest);
    scheduled.has(date);
    date = dayAfter(date)
  ) {
    daysScheduled += 1;
  }
  return {
    dailySets: await readScheduledDailySets(db, now, dates),
    daysScheduled,
    unusedQuestions: (await unusedQuestionIds(db)).length,
  };
}

export type SwapOutcome =
  | { ok: true; dailySet: ScheduledDailySet }
  | Refusal<SwapError['error'], 400 | 404 | 409>;

const positionColumns = {
  1: 'firstQuestionId',
  2: 'secondQuestionId',
  3: 'thirdQuestionId',
} as const;

/**
 * Swaps the question at a position of a Daily Set whose date has not begun
 * anywhere, for the unused question named or, without one, an unused
 * question drawn at random. The question swapped out is unused again.
 */
export async function swapQuestion(
  db: Database,
  now: Date,
  date: string,
  body: unknown,
): Promise<SwapOutcome> {
  if (!calendarDate.safeParse(date).success) {
    return refuse(400, 'invalid-date');
  }
  const request = swapRequest.safeParse(body);
  if (!request.success) return refuse(400, 'invalid-swap');
  const { position, questionId } = request.data;

  const outcome = await withScheduleLock(
    db,
    async (tx): Promise<SwapOutcome | undefined> => {
      const [dailySet] = await tx
        .select()
        .from(dailySets)
        .where(eq(dailySets.date, date));
      if (!dailySet) return refuse(404, 'no-daily-set');
      if (date <= datesTodaySomewhere(now).newest) {
        return refuse(409, 'daily-set-started');
      }
      const unused = await unusedQuestionIds(tx);
      let replacement: string | undefined;
      if (questionId === undefined) {
        replacement = shuffle(unused)[0];
        if (!replacement) return refuse(409, 'no-unused-question');
      } else if (unused.includes(questionId)) {
        replacement = questionId;
      } else {
        return refuse(409, 'question-not-available');
      }
      await tx
        .update(dailySets)
        .set({ [positionColumns[position]]: replacement })
        .where(eq(dailySets.date, date));
      return undefined;
    },
  );
  if (outcome) return outcome;
  const [dailySet] = await readScheduledDailySets(db, now, [date]);
  return { ok: true, dailySet: dailySet! };
}

type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

/**
 * Runs a change of the schedule in a transaction that first locks every
 * question until it commits, so that two changes of the schedule never use
 * the same unused question.
 */
async function withScheduleLock<T>(
  db: Database,
  change: (tx: Transaction) => Promise<T>,
): Promise<T> {
  return db.transaction(
    async (tx) => {
      await tx.select({ id: questions.id }).from(questions).for('update');
      return change(tx);
    },
    // Once the lock is granted, reads see what the previous holder committed.
    { isolationLevel: 'read committed' },
  );
}

/** The identifiers of the published questions no Daily Set uses. */
async function unusedQuestionIds(
  db: Database | Transaction,
): Promise<string[]> {
  const rows = await db
    .select({ id: questions.id })
    .from(questions)
    .where(
      sql`${questions.id} NOT IN (
        SELECT ${dailySets.firstQuestionId} FROM ${dailySets}
        UNION SELECT ${dailySets.secondQuestionId} FROM ${dailySets}
        UNION SELECT ${dailySets.thirdQuestionId} FROM ${dailySets}
      )`,
    )
    .orderBy(asc(questions.id));
  return rows.map((row) => row.id);
}

/** The Daily Sets of some dates, oldest first, with the wording of their questions. */
async function readScheduledDailySets(
  db: Database,
  now: Date,
  dates: readonly string[],
): Promise<ScheduledDailySet[]> {
  if (dates.length === 0) return [];
  const rows = await db
    .select()
    .from(dailySets)
    .where(inArray(dailySets.date, [...dates]))
    .orderBy(asc(dailySets.date));
  const ids = rows.flatMap((row) => [
    row.firstQuestionId,
    row.secondQuestionId,
    row.thirdQuestionId,
  ]);
  const wordings = new Map(
    (
      await db
        .select({ id: questions.id, wording: questions.wording })
        .from(questions)
        .where(inArray(questions.id, ids))
    ).map((row) => [row.id, row.wording]),
  );
  const { newest } = datesTodaySomewhere(now);
  return rows.map((row) => ({
    date: row.date,
    fromArchive: row.fromArchive,
    editable: row.date > newest,
    questions: [
      row.firstQuestionId,
      row.secondQuestionId,
      row.thirdQuestionId,
    ].map((id) => ({ id, wording: wordings.get(id) ?? '' })),
  }));
}

/** The calendar date after a date written YYYY-MM-DD. */
function dayAfter(date: string): string {
  const next = new Date(`${date}T00:00:00.000Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return next.toISOString().slice(0, 10);
}

/** A copy in random order (Fisher–Yates). */
function shuffle<T>(items: readonly T[]): T[] {
  const shuffled = [...items];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const other = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[other]] = [shuffled[other]!, shuffled[index]!];
  }
  return shuffled;
}
