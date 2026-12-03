import type { Breakdown, Frame, Source } from '@thumbsy/contract';
import { sql } from 'drizzle-orm';
import {
  customType,
  bigint,
  boolean,
  char,
  date,
  datetime,
  mysqlTable,
  text,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/mysql-core';

/**
 * A value stored as JSON text. MariaDB's JSON type is plain LONGTEXT, which
 * the driver hands back unparsed, so the conversion happens here.
 */
function jsonText<T>(name: string) {
  return customType<{ data: T; driverData: string }>({
    dataType: () => 'longtext',
    toDriver: (value) => JSON.stringify(value),
    fromDriver: (value) => JSON.parse(value) as T,
  })(name);
}

export const questions = mysqlTable('questions', {
  id: varchar('id', { length: 100 }).primaryKey(),
  wording: text('wording').notNull(),
  frame: jsonText<Frame>('frame').notNull(),
  unit: varchar('unit', { length: 100 }).notNull(),
  trueAnswer: bigint('true_answer', {
    mode: 'number',
    unsigned: true,
  }).notNull(),
  sources: jsonText<Source[]>('sources').notNull(),
  breakdown: jsonText<Breakdown>('breakdown').notNull(),
  /** Its True Answer, Sources or Breakdown changed after it was first published. */
  corrected: boolean('corrected').notNull().default(false),
});

/** The three questions of each calendar date, in the order they are played. */
export const dailySets = mysqlTable('daily_sets', {
  date: date('date', { mode: 'string' }).primaryKey(),
  firstQuestionId: varchar('first_question_id', { length: 100 })
    .notNull()
    .references(() => questions.id),
  secondQuestionId: varchar('second_question_id', { length: 100 })
    .notNull()
    .references(() => questions.id),
  thirdQuestionId: varchar('third_question_id', { length: 100 })
    .notNull()
    .references(() => questions.id),
  /** A rerun of an older Daily Set (ticket 13). */
  fromArchive: boolean('from_archive').notNull().default(false),
});

export const estimates = mysqlTable(
  'estimates',
  {
    id: bigint('id', { mode: 'number', unsigned: true })
      .autoincrement()
      .primaryKey(),
    /** Anonymous identifier generated on the Player's device. */
    playerId: char('player_id', { length: 36 }).notNull(),
    questionId: varchar('question_id', { length: 100 })
      .notNull()
      .references(() => questions.id),
    dailySetDate: date('daily_set_date', { mode: 'string' })
      .notNull()
      .references(() => dailySets.date),
    value: bigint('value', { mode: 'number', unsigned: true }).notNull(),
    sentAt: datetime('sent_at', { fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
  },
  (table) => [
    // One Estimate per Player, question and Daily Set date.
    uniqueIndex('estimates_player_question_date').on(
      table.playerId,
      table.questionId,
      table.dailySetDate,
    ),
  ],
);
