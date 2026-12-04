import {
  calendarDate,
  swapRequest,
  type ScheduledDailySet,
  type ScheduleResponse,
  type SwapError,
} from '@thumbsy/contract';
import { datesTodaySomewhere, dayAfter } from '@thumbsy/core';
import { asc, eq, gte, inArray, sql } from 'drizzle-orm';
import { dailySetRow, questionColumnAt, questionIdsOf } from './dailySet';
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
  const { oldest, newest } = datesTodaySomewhere(now);
  const drawn = await withScheduleLock(db, async (tx) => {
    const unused = shuffle(await unusedQuestionIds(tx));
    const scheduled = new Set(await scheduledDatesFrom(tx, oldest));
    const rows = [];
    let date = oldest;
    for (let next = 0; next + 3 <= unused.length; next += 3) {
      while (scheduled.has(date)) date = dayAfter(date);
      rows.push(
        dailySetRow(date, [
          unused[next]!,
          unused[next + 1]!,
          unused[next + 2]!,
        ]),
      );
      date = dayAfter(date);
    }
    if (rows.length > 0) await tx.insert(dailySets).values(rows);
    return rows.map((row) => row.date);
  });
  return readScheduledDailySets(db, newest, drawn);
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
  const dates = await scheduledDatesFrom(db, oldest);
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
    dailySets: await readScheduledDailySets(db, newest, dates),
    daysScheduled,
    unusedQuestions: (await unusedQuestionIds(db)).length,
  };
}

export type SwapOutcome =
  | { ok: true; dailySet: ScheduledDailySet }
  | Refusal<SwapError['error'], 400 | 404 | 409>;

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

  const { newest } = datesTodaySomewhere(now);
  const outcome = await withScheduleLock(
    db,
    async (tx): Promise<SwapOutcome | undefined> => {
      const [dailySet] = await tx
        .select()
        .from(dailySets)
        .where(eq(dailySets.date, date));
      if (!dailySet) return refuse(404, 'no-daily-set');
      if (hasStarted(date, newest)) {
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
        .set({ [questionColumnAt[position]]: replacement })
        .where(eq(dailySets.date, date));
      return undefined;
    },
  );
  if (outcome) return outcome;
  const [dailySet] = await readScheduledDailySets(db, newest, [date]);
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

/** The dates with a Daily Set from a date onwards, oldest first. */
async function scheduledDatesFrom(
  db: Database | Transaction,
  from: string,
): Promise<string[]> {
  const rows = await db
    .select({ date: dailySets.date })
    .from(dailySets)
    .where(gte(dailySets.date, from))
    .orderBy(asc(dailySets.date));
  return rows.map((row) => row.date);
}

/**
 * Whether a date has started somewhere on Earth, given the newest date that
 * is today somewhere: Players may have played its Daily Set.
 */
function hasStarted(date: string, newest: string): boolean {
  return date <= newest;
}

/** The Daily Sets of some dates, oldest first, with the wording of their questions. */
async function readScheduledDailySets(
  db: Database,
  newest: string,
  dates: readonly string[],
): Promise<ScheduledDailySet[]> {
  if (dates.length === 0) return [];
  const rows = await db
    .select()
    .from(dailySets)
    .where(inArray(dailySets.date, [...dates]))
    .orderBy(asc(dailySets.date));
  const wordings = new Map(
    (
      await db
        .select({ id: questions.id, wording: questions.wording })
        .from(questions)
        .where(inArray(questions.id, rows.flatMap(questionIdsOf)))
    ).map((row) => [row.id, row.wording]),
  );
  return rows.map((row) => ({
    date: row.date,
    fromArchive: row.fromArchive,
    started: hasStarted(row.date, newest),
    questions: questionIdsOf(row).map((id) => ({
      id,
      wording: wordings.get(id) ?? '',
    })),
  }));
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
